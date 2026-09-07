import copy

import pytest

from app.schemas.review import RiskLevel
from app.services import consensus
from app.services.canonical import assert_no_floats, canonical_hash
from app.services.evidence import (
    SCHEMA_VERSION,
    build_evidence_bundle,
    bundle_hash,
    resolve_final_risk,
    review_hash,
)
from tests.factories import make_finding, make_pr, make_review

FIXED_TIME = "2026-01-03T10:00:00Z"


def build(pr=None, a=None, b=None):
    pr = pr or make_pr()
    a = a or make_review("A")
    b = b or make_review("B")
    return build_evidence_bundle(pr, [a, b], consensus.analyze(a, b), FIXED_TIME)


def test_bundle_is_deterministic():
    assert bundle_hash(build()) == bundle_hash(build())


def test_bundle_contains_no_source_code():
    """A public chain must not receive private diffs; commitments only."""
    bundle = build()
    flat = repr(bundle)
    assert "@@ -1 +1 @@" not in flat
    assert "+new" not in flat
    assert "diff_hash" in bundle["source"]


def test_bundle_contains_no_free_text_review_bodies():
    bundle = build()
    assert "misses an expiry check" not in repr(bundle)
    assert all("review_hash" in r for r in bundle["reviews"])


def test_bundle_has_no_floats():
    assert_no_floats(build())


def test_changing_a_finding_changes_the_evidence_hash():
    base = build()
    altered_review = make_review(
        "A", findings=[make_finding(title="Completely different problem")]
    )
    altered = build(a=altered_review)
    assert bundle_hash(base) != bundle_hash(altered)


def test_changing_the_risk_level_changes_the_evidence_hash():
    base = build()
    altered = build(a=make_review("A", risk_level=RiskLevel.LOW, risk_score=10))
    assert bundle_hash(base) != bundle_hash(altered)


def test_changing_the_reviewed_commit_changes_the_evidence_hash():
    base = build()
    altered = build(pr=make_pr(head_sha="f" * 40))
    assert bundle_hash(base) != bundle_hash(altered)


def test_one_character_edit_to_the_bundle_changes_the_hash():
    """The tamper demo, at the unit level."""
    bundle = build()
    tampered = copy.deepcopy(bundle)
    tampered["final_risk"] = "LOW"
    assert bundle_hash(bundle) != bundle_hash(tampered)


def test_review_hash_ignores_bookkeeping_but_not_opinion():
    a1 = make_review("A", files_analyzed=2)
    a2 = make_review("A", files_analyzed=99)  # bookkeeping only
    assert review_hash(a1) == review_hash(a2)

    a3 = make_review("A", risk_score=1)
    assert review_hash(a1) != review_hash(a3)


def test_final_risk_takes_the_highest_assessment():
    a = make_review("A", risk_level=RiskLevel.MEDIUM)
    b = make_review("B", risk_level=RiskLevel.CRITICAL)
    assert resolve_final_risk([a, b]) == RiskLevel.CRITICAL


def test_single_reviewer_bundle_is_explicit_about_it():
    bundle = build_evidence_bundle(make_pr(), [make_review("A")], None, FIXED_TIME)
    assert bundle["consensus"]["verdict"] == "SINGLE_REVIEWER"
    assert len(bundle["reviews"]) == 1


def test_bundle_requires_at_least_one_review():
    with pytest.raises(ValueError):
        build_evidence_bundle(make_pr(), [], None, FIXED_TIME)


def test_schema_version_is_present_and_hashed():
    bundle = build()
    assert bundle["schema_version"] == SCHEMA_VERSION
    bumped = dict(bundle, schema_version="9.9")
    assert canonical_hash(bundle) != canonical_hash(bumped)
