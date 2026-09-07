"""
Evidence bundle assembly.

The bundle is the only artifact that is hashed and anchored. It deliberately
contains commitments rather than content:

  * no source code, so a private diff is never published on a public chain;
  * no API keys or tokens;
  * no free-text review bodies -- only each review's hash, plus the small set
    of structured values (risk, counts) that the UI needs to render a claim.

Anyone holding the full review JSON can recompute the review hashes and then
the bundle hash, and check that against the chain.
"""
from __future__ import annotations

from datetime import datetime, timezone

from app.schemas.github import PRInfo
from app.schemas.review import ReviewResult, RiskLevel
from app.services.canonical import canonical_hash, canonical_json
from app.services.source_fingerprint import build_source_descriptor

SCHEMA_VERSION = "1.0"

_RISK_RANK = {"LOW": 0, "MEDIUM": 1, "HIGH": 2, "CRITICAL": 3}
_RISK_BY_RANK = {v: k for k, v in _RISK_RANK.items()}


def review_hash(review: ReviewResult) -> str:
    """SHA-256 over the canonical form of a single reviewer's opinion."""
    return canonical_hash(review.content_document())


def _review_entry(review: ReviewResult) -> dict:
    return {
        "role": review.role,
        "provider": review.provider,
        "model": review.model_used,
        "risk_level": review.risk_level.value,
        "risk_score": review.risk_score,
        "findings_count": len(review.findings),
        "review_hash": review_hash(review),
    }


def resolve_final_risk(reviews: list[ReviewResult]) -> RiskLevel:
    """
    Take the highest risk any reviewer assigned.

    Deliberately conservative: when two reviewers disagree, the bundle records
    the more severe assessment as the headline. The disagreement itself is
    preserved in the consensus block, so nothing is hidden by this choice.
    """
    highest = max(_RISK_RANK[r.risk_level.value] for r in reviews)
    return RiskLevel(_RISK_BY_RANK[highest])


def build_evidence_bundle(
    pr: PRInfo,
    reviews: list[ReviewResult],
    consensus: dict | None,
    created_at: str | None = None,
) -> dict:
    """Assemble the canonical bundle. Key order is irrelevant; hashing sorts."""
    if not reviews:
        raise ValueError("an evidence bundle requires at least one review")

    return {
        "schema_version": SCHEMA_VERSION,
        "created_at": created_at or datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "source": build_source_descriptor(pr),
        "reviews": [_review_entry(r) for r in reviews],
        "consensus": consensus or {
            "verdict": "SINGLE_REVIEWER",
            "method": "deterministic-v1",
            "note": "Only one reviewer ran; no consensus was computed.",
        },
        "final_risk": resolve_final_risk(reviews).value,
    }


def bundle_hash(bundle: dict) -> str:
    return canonical_hash(bundle)


def bundle_canonical_json(bundle: dict) -> str:
    return canonical_json(bundle)
