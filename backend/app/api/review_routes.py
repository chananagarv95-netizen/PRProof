"""Review, evidence and verification endpoints."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.core.deps import get_github_service, get_settings, get_storage
from app.schemas.review import (
    ReviewResponse,
    ReviewResult,
    VerifyRequest,
    VerifyResponse,
)
from app.services import consensus as consensus_engine
from app.services.ai_factory import create_reviewer_pair
from app.services.ai_provider import AIProviderError
from app.services.canonical import CanonicalizationError, canonical_hash
from app.services.commitments import CommitmentError, build_onchain_args
from app.services.evidence import (
    build_evidence_bundle,
    bundle_canonical_json,
    bundle_hash,
)
from app.services.github import GitHubError

router = APIRouter()


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


class ReviewRequest(BaseModel):
    pr_url: str = Field(max_length=500)


class AnchorRequest(BaseModel):
    """
    A pointer to the transaction that anchored this evidence.

    The shapes are validated even though this record is never trusted by
    verification: it is shown in the UI as "anchored", and a record that cannot
    possibly be a transaction should not be able to make that claim.
    """

    transaction_hash: str = Field(pattern=r"^0x[0-9a-fA-F]{64}$")
    chain_id: int = Field(ge=1)
    contract_address: str = Field(pattern=r"^0x[0-9a-fA-F]{40}$")
    wallet_address: str = Field(pattern=r"^0x[0-9a-fA-F]{40}$")


@router.post("/reviews", response_model=ReviewResponse)
async def create_review(request: ReviewRequest) -> ReviewResponse:
    settings = get_settings()
    github = get_github_service()
    storage = get_storage()
    notes: list[str] = []

    try:
        pr_info = await github.fetch_pr_info(request.pr_url)
    except GitHubError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    if pr_info.truncated:
        notes.append(
            f"Analysis scope: {len(pr_info.files)} of {pr_info.changed_files} "
            f"changed files. {pr_info.omitted_reason}"
        )

    try:
        reviewer_a, reviewer_b = create_reviewer_pair(settings)
    except AIProviderError as e:
        raise HTTPException(status_code=503, detail=str(e)) from e

    try:
        review_a: ReviewResult = await reviewer_a.review(pr_info, role="A")
    except AIProviderError as e:
        raise HTTPException(status_code=502, detail=f"Reviewer A failed: {e}") from e

    review_b: ReviewResult | None = None
    consensus_block: dict | None = None
    consensus_detail: dict | None = None

    if reviewer_b is not None:
        try:
            # Reviewer B never sees reviewer A's output; it re-reads the same PR.
            review_b = await reviewer_b.review(pr_info, role="B")
        except AIProviderError as e:
            notes.append(f"Independent second review unavailable: {e}")
        else:
            if reviewer_b.provider_name == reviewer_a.provider_name and (
                reviewer_b.model_name == reviewer_a.model_name
            ):
                notes.append(
                    "Reviewer B used the same provider and model as reviewer A, "
                    "under an independent adversarial prompt. Independence is "
                    "prompt-level only."
                )
            consensus_block = consensus_engine.analyze(review_a, review_b)
            consensus_detail = consensus_engine.shared_finding_detail(review_a, review_b)
    else:
        notes.append(
            "Only one AI provider is configured, so no independent second review was run."
        )

    reviews = [r for r in (review_a, review_b) if r is not None]
    created_at = _utc_now()

    review_id = str(uuid.uuid4())

    try:
        bundle = build_evidence_bundle(pr_info, reviews, consensus_block, created_at)
        canonical = bundle_canonical_json(bundle)
        evidence_hash = bundle_hash(bundle)
        onchain = build_onchain_args(
            review_id,
            bundle,
            evidence_hash,
            chain_id=settings.chain_id,
            contract_address=settings.contract_address,
        )
    except CanonicalizationError as e:
        raise HTTPException(status_code=500, detail=f"Evidence canonicalization failed: {e}") from e
    except CommitmentError as e:
        raise HTTPException(status_code=500, detail=f"Commitment derivation failed: {e}") from e

    response = ReviewResponse(
        review_id=review_id,
        created_at=created_at,
        pr_info=pr_info,
        review_a=review_a,
        review_b=review_b,
        consensus=consensus_block,
        consensus_detail=consensus_detail,
        evidence=bundle,
        evidence_canonical_json=canonical,
        evidence_hash=evidence_hash,
        onchain=onchain,
        notes=notes,
    )
    await storage.store_review(review_id, response.model_dump(mode="json"))
    return response


@router.get("/reviews")
async def list_reviews(limit: int = 50):
    return await get_storage().list_reviews(limit)


@router.get("/reviews/{review_id}", response_model=ReviewResponse)
async def get_review(review_id: str) -> ReviewResponse:
    data = await get_storage().get_review(review_id)
    if not data:
        raise HTTPException(status_code=404, detail="Review not found")
    data.pop("anchor", None)
    return ReviewResponse(**data)


@router.post("/reviews/{review_id}/anchor")
async def record_anchor(review_id: str, request: AnchorRequest):
    """
    Record which transaction anchored this evidence.

    Convenience only. Verification never trusts this record; it recomputes the
    hash and reads the chain.
    """
    ok = await get_storage().record_anchor(review_id, request.model_dump())
    if not ok:
        raise HTTPException(status_code=404, detail="Review not found")
    return {"recorded": True, "review_id": review_id}


@router.post("/verify", response_model=VerifyResponse)
async def verify(request: VerifyRequest) -> VerifyResponse:
    """
    Recompute the evidence hash from supplied evidence.

    This endpoint answers exactly one question: does this document hash to this
    value? It deliberately does not report a stored boolean. The on-chain
    comparison is performed by the client against its own RPC endpoint, so a
    complete verification never has to trust this server -- see
    docs/VERIFICATION.md.
    """
    storage = get_storage()
    stored: dict | None = None

    if request.review_id:
        stored = await storage.get_review(request.review_id)
        if not stored and request.evidence is None and request.evidence_canonical_json is None:
            raise HTTPException(status_code=404, detail="Review not found")

    if request.evidence is not None:
        try:
            computed = canonical_hash(request.evidence)
        except CanonicalizationError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e
    elif request.evidence_canonical_json is not None:
        import json as _json

        try:
            parsed = _json.loads(request.evidence_canonical_json)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=f"Invalid JSON: {e}") from e
        computed = canonical_hash(parsed)
    elif stored is not None:
        computed = canonical_hash(stored["evidence"])
    else:
        raise HTTPException(
            status_code=400,
            detail="Provide evidence, evidence_canonical_json, or a known review_id.",
        )

    stored_hash = stored.get("evidence_hash") if stored else None
    matches_stored = (stored_hash == computed) if stored_hash else None

    if matches_stored is True:
        verdict, detail = "HASH_MATCH", (
            "The supplied evidence hashes to the same value recorded for this review. "
            "Check the hash against the chain to complete verification."
        )
    elif matches_stored is False:
        verdict, detail = "HASH_MISMATCH", (
            "The supplied evidence does NOT hash to the value recorded for this "
            "review. It has been modified."
        )
    else:
        verdict, detail = "COMPUTED", (
            "Hash computed. No stored review was referenced, so there is nothing "
            "to compare against here; compare it against the chain."
        )

    return VerifyResponse(
        review_id=request.review_id,
        computed_hash=computed,
        stored_hash=stored_hash,
        matches_stored=matches_stored,
        onchain_checked=False,
        verdict=verdict,
        detail=detail,
    )
