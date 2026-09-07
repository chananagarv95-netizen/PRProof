"""
The commitments that go on chain, derived from the evidence bundle alone.

Every value `submitAttestation` takes is a function of the bundle, with one
deliberate exception: the attestation id, which is derived from the review id
so that two attestations of the same evidence can be told apart.

That distinction is the whole point of this module. A third party who holds
nothing but an evidence bundle JSON file must be able to recompute the
repository, pull-request and source-commit commitments, the risk score, the
reviewer count, the consensus enum, the agreement score and the schema version,
and check every one of them against what an attestation actually stores. They
find the attestation by evidence hash via `getAttestationsByEvidence`, so they
never need the review id -- and therefore never need this server.

`frontend/src/lib/commitments.ts` is a line-for-line mirror of this file, and
tests/fixtures/commitment_vectors.json pins the two together so they cannot
drift apart without failing CI.
"""
from __future__ import annotations

import re

from app.services.canonical import canonical_hash, to_bytes32

# Contract enum PRProofRegistry.Consensus. The ordering is part of the ABI, so
# it is pinned here rather than derived from the verdict strings.
CONSENSUS_ENUM = {"SINGLE_REVIEWER": 0, "STRONG": 1, "PARTIAL": 2, "DISAGREEMENT": 3}

_VERSION_PART_RE = re.compile(r"[+-]?[0-9]+")


class CommitmentError(ValueError):
    """A bundle does not carry the fields a commitment needs."""


def repository_commitment(repository: str) -> str:
    """Commitment to "owner/repo"."""
    return canonical_hash({"repository": repository})


def pull_request_commitment(repository: str, pull_request: int) -> str:
    """Commitment to the repository together with the PR number."""
    return canonical_hash({"repository": repository, "pull_request": pull_request})


def source_commit_commitment(base_commit: str, head_commit: str) -> str:
    """Commitment to the exact revision range that was reviewed."""
    return canonical_hash({"base": base_commit, "head": head_commit})


def attestation_id_for(review_id: str) -> str:
    """
    The id an attestation is filed under.

    Derived from the review id rather than from the evidence hash so the same
    evidence can be anchored more than once -- by a second wallet, or after a
    failed transaction -- without colliding. A verifier who does not know the
    review id looks the attestation up by evidence hash instead.
    """
    return canonical_hash({"review_id": review_id})


def pack_evidence_version(schema_version: str) -> int:
    """
    Pack "major.minor" into the uint16 the contract stores.

    An on-chain reader has to know which schema a commitment was produced under
    in order to reproduce the hash, and a version string will not fit in a
    cheap slot. major*100 + minor keeps it ordered and readable ("1.0" -> 100).
    """
    parts = str(schema_version).split(".")

    # Digits only. int() accepts " 1 " and "+1", JavaScript's Number() accepts
    # "" and "0x10"; each side would then pack a version the other rejects, and
    # a version packed differently is a commitment that will never match.
    def parse(text: str) -> int:
        if not _VERSION_PART_RE.fullmatch(text):
            raise CommitmentError(f"unparsable schema version {schema_version!r}")
        return int(text)

    major = parse(parts[0])
    minor = parse(parts[1]) if len(parts) > 1 else 0
    packed = major * 100 + minor
    if not 0 <= packed <= 65535:
        raise CommitmentError(f"schema version {schema_version} does not fit in uint16")
    return packed


def headline_risk_score(bundle: dict) -> int:
    """Highest risk score across reviewers, matching final_risk's conservatism."""
    scores = [int(r.get("risk_score", 0)) for r in bundle.get("reviews", [])]
    return max(scores) if scores else 0


def consensus_code(bundle: dict) -> int:
    """
    The contract's Consensus enum for this bundle.

    An unrecognised verdict falls back to SINGLE rather than to a stronger
    claim: a future verdict string must never be silently anchored as STRONG.
    """
    verdict = (bundle.get("consensus") or {}).get("verdict", "SINGLE_REVIEWER")
    return CONSENSUS_ENUM.get(verdict, 0)


def agreement_bps(bundle: dict) -> int:
    """Agreement score in basis points; zero when no consensus was computed."""
    return int((bundle.get("consensus") or {}).get("agreement_bps", 0))


def derive_from_bundle(bundle: dict, evidence_hash: str) -> dict:
    """
    Everything an attestation commits to that a verifier can recompute.

    Deliberately excludes the attestation id, which is not a function of the
    bundle. Callers that need the full argument set use `build_onchain_args`;
    callers that are *checking* an attestation use this, because these are
    exactly the fields they can derive without trusting anyone.
    """
    try:
        source = bundle["source"]
        repository = source["repository"]
        pull_request = source["pull_request"]
        base_commit = source["base_commit"]
        head_commit = source["head_commit"]
        schema_version = bundle["schema_version"]
    except (KeyError, TypeError) as e:
        raise CommitmentError(f"evidence bundle is missing {e}") from e

    return {
        "repository_hash": repository_commitment(repository),
        "pull_request_hash": pull_request_commitment(repository, pull_request),
        "source_commit_hash": source_commit_commitment(base_commit, head_commit),
        "evidence_hash": to_bytes32(evidence_hash),
        "risk_score": headline_risk_score(bundle),
        "reviewer_count": len(bundle.get("reviews", [])),
        "consensus": consensus_code(bundle),
        "agreement_bps": agreement_bps(bundle),
        "evidence_version": pack_evidence_version(schema_version),
    }


def build_onchain_args(
    review_id: str,
    bundle: dict,
    evidence_hash: str,
    chain_id: int,
    contract_address: str,
) -> dict:
    """
    The exact arguments the wallet should pass to `submitAttestation`.

    Every value is derived server-side from the same bundle that was hashed, so
    the client cannot anchor a commitment that differs from what it displayed.
    The id commitments are SHA-256 digests, already 32 bytes -- nothing is
    truncated and nothing is re-hashed.
    """
    args = derive_from_bundle(bundle, evidence_hash)
    args["attestation_id"] = attestation_id_for(review_id)
    args["schema_version"] = bundle["schema_version"]
    args["chain_id"] = chain_id
    args["contract_address"] = contract_address
    return args
