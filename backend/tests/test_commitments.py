"""
Commitment derivation.

The decisive property here is that a verifier holding nothing but the evidence
bundle derives byte-identical values to the ones the server told the wallet to
anchor. If that ever stops holding, independent verification degrades into
trusting this server, which is the one thing the product must not require.
"""
import pytest

from app.services import commitments
from app.services.canonical import canonical_hash
from app.services.commitments import (
    CONSENSUS_ENUM,
    CommitmentError,
    attestation_id_for,
    build_onchain_args,
    derive_from_bundle,
    pack_evidence_version,
)
from app.services.evidence import build_evidence_bundle, bundle_hash
from tests.factories import make_pr, make_review


def _bundle(consensus=None, reviews=None):
    pr = make_pr()
    reviews = reviews or [make_review(role="A"), make_review(role="B")]
    return pr, build_evidence_bundle(pr, reviews, consensus, "2026-01-03T10:00:00Z")


# ------------------------------------------------------- the core property

def test_a_verifier_with_only_the_bundle_derives_what_was_anchored():
    _, bundle = _bundle({"verdict": "STRONG", "agreement_bps": 8800, "method": "deterministic-v1"})
    evidence_hash = bundle_hash(bundle)

    anchored = build_onchain_args(
        "5a7f1c2e-0000-4000-8000-000000000000",
        bundle,
        evidence_hash,
        chain_id=11155111,
        contract_address="0x" + "ab" * 20,
    )
    # What a third party can compute holding only the bundle file.
    derived = derive_from_bundle(bundle, evidence_hash)

    for field in derived:
        assert derived[field] == anchored[field], f"{field} is not independently derivable"

    # The attestation id is the one value that is NOT bundle-derivable, which
    # is exactly why lookup by evidence hash exists on the contract.
    assert "attestation_id" not in derived


def test_every_submitattestation_argument_is_present():
    _, bundle = _bundle()
    args = build_onchain_args("rid", bundle, bundle_hash(bundle), 11155111, "")
    for field in (
        "attestation_id", "repository_hash", "pull_request_hash",
        "source_commit_hash", "evidence_hash", "risk_score",
        "reviewer_count", "consensus", "agreement_bps", "evidence_version",
    ):
        assert field in args, f"{field} missing from the anchoring arguments"


def test_a_tampered_bundle_derives_different_commitments():
    _, bundle = _bundle()
    clean = derive_from_bundle(bundle, bundle_hash(bundle))

    bundle["source"]["head_commit"] = "f" * 40
    tampered = derive_from_bundle(bundle, bundle_hash(bundle))

    assert tampered["source_commit_hash"] != clean["source_commit_hash"]
    assert tampered["evidence_hash"] != clean["evidence_hash"]


def test_repository_and_pull_request_commitments_are_distinct():
    """A PR commitment must not collapse onto its repository commitment."""
    _, bundle = _bundle()
    d = derive_from_bundle(bundle, bundle_hash(bundle))
    assert d["repository_hash"] != d["pull_request_hash"]


def test_pull_request_commitment_separates_two_prs_in_one_repo():
    a = commitments.pull_request_commitment("acme/widgets", 41)
    b = commitments.pull_request_commitment("acme/widgets", 42)
    assert a != b


def test_commitments_are_full_length_digests():
    _, bundle = _bundle()
    d = derive_from_bundle(bundle, bundle_hash(bundle))
    for field in ("repository_hash", "pull_request_hash", "source_commit_hash", "evidence_hash"):
        assert len(d[field]) == 66 and d[field].startswith("0x"), field


# --------------------------------------------------------------- id + enum

def test_attestation_id_is_deterministic_and_review_scoped():
    assert attestation_id_for("abc") == attestation_id_for("abc")
    assert attestation_id_for("abc") != attestation_id_for("abd")
    assert attestation_id_for("abc") == canonical_hash({"review_id": "abc"})


def test_evidence_version_packs_major_and_minor():
    assert pack_evidence_version("1.0") == 100
    assert pack_evidence_version("1.4") == 104
    assert pack_evidence_version("2.0") == 200
    assert pack_evidence_version("1") == 100


def test_evidence_version_rejects_what_a_uint16_cannot_hold():
    with pytest.raises(CommitmentError):
        pack_evidence_version("700.0")
    with pytest.raises(CommitmentError):
        pack_evidence_version("v1.0")


def test_consensus_enum_matches_contract_ordering():
    """Pinned to PRProofRegistry.Consensus; reordering it breaks every anchor."""
    assert CONSENSUS_ENUM == {
        "SINGLE_REVIEWER": 0, "STRONG": 1, "PARTIAL": 2, "DISAGREEMENT": 3
    }


def test_an_unknown_verdict_never_anchors_as_a_stronger_claim():
    _, bundle = _bundle({"verdict": "OVERWHELMING_AGREEMENT", "agreement_bps": 9900})
    assert commitments.consensus_code(bundle) == CONSENSUS_ENUM["SINGLE_REVIEWER"]


def test_a_single_reviewer_bundle_anchors_zero_agreement():
    _, bundle = _bundle(None, [make_review(role="A")])
    d = derive_from_bundle(bundle, bundle_hash(bundle))
    assert d["consensus"] == 0
    assert d["agreement_bps"] == 0
    assert d["reviewer_count"] == 1


# ------------------------------------------------------------ risk headline

def test_headline_risk_score_takes_the_higher_reviewer():
    _, bundle = _bundle(None, [
        make_review(role="A", risk_score=31),
        make_review(role="B", risk_score=88),
    ])
    assert derive_from_bundle(bundle, bundle_hash(bundle))["risk_score"] == 88


def test_risk_score_stays_inside_the_contract_uint8_range():
    _, bundle = _bundle(None, [make_review(role="A", risk_score=100)])
    assert 0 <= derive_from_bundle(bundle, bundle_hash(bundle))["risk_score"] <= 100


# ------------------------------------------------------------------ errors

def test_a_bundle_missing_its_source_block_is_rejected():
    with pytest.raises(CommitmentError):
        derive_from_bundle({"schema_version": "1.0"}, "0x" + "1" * 64)


def test_a_bundle_missing_its_schema_version_is_rejected():
    _, bundle = _bundle()
    del bundle["schema_version"]
    with pytest.raises(CommitmentError):
        derive_from_bundle(bundle, bundle_hash(bundle))


@pytest.mark.parametrize("bad", ["1.", "", "  1 ", "0x10.0", "v1.0", "1.x"])
def test_schema_version_parsing_is_strict_on_both_sides(bad):
    """
    Keeps the packing guard identical to the TypeScript mirror.

    Python's int() accepts " 1 " and JavaScript's Number() accepts "" and
    "0x10". Either asymmetry would let one side pack a version the other
    refuses, and a version packed differently is a commitment that can never
    match on chain. frontend/scripts/check-commitments.mjs asserts the same
    list.
    """
    with pytest.raises(CommitmentError):
        pack_evidence_version(bad)
