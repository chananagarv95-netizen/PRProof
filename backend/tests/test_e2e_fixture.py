"""
Keeps the contract-side end-to-end fixture honest.

contracts/test/fixtures/e2e_attestation.json is a frozen bundle produced by
tests/gen_e2e_fixture.py, and contracts/test/EndToEnd.test.js anchors it on a
local chain. A frozen fixture is only useful while the code that produced it
still agrees with it: if canonicalization or commitment derivation changed, the
contract test would keep passing against behaviour that no longer exists.

These assertions are what stop that. They are deliberately independent of the
fixture's timestamp, so regenerating is never required just because time
passed -- only because something real changed.
"""
import json
import pathlib

import pytest

from app.services.canonical import canonical_json
from app.services.commitments import derive_from_bundle
from app.services.evidence import SCHEMA_VERSION, bundle_hash

FIXTURE_PATH = (
    pathlib.Path(__file__).resolve().parents[2]
    / "contracts" / "test" / "fixtures" / "e2e_attestation.json"
)


@pytest.fixture(scope="module")
def fixture() -> dict:
    if not FIXTURE_PATH.exists():
        pytest.fail(
            f"{FIXTURE_PATH} is missing. Regenerate it with "
            "`python tests/gen_e2e_fixture.py`."
        )
    return json.loads(FIXTURE_PATH.read_text("utf-8"))


def test_the_frozen_bundle_still_hashes_to_its_recorded_value(fixture):
    """Canonicalization has not drifted since the fixture was produced."""
    assert bundle_hash(fixture["evidence"]) == fixture["evidence_hash"], (
        "canonicalization changed; regenerate with tests/gen_e2e_fixture.py"
    )
    assert canonical_json(fixture["evidence"]) == fixture["evidence_canonical_json"]


def test_the_frozen_commitments_are_what_this_code_derives_today(fixture):
    derived = derive_from_bundle(fixture["evidence"], fixture["evidence_hash"])
    for field, value in derived.items():
        assert fixture["onchain"][field] == value, f"{field} drifted from the fixture"


def test_the_fixture_uses_the_current_evidence_schema(fixture):
    """A schema bump must regenerate the fixture rather than be papered over."""
    assert fixture["evidence"]["schema_version"] == SCHEMA_VERSION


def test_the_fixture_exercises_two_reviewers_and_a_real_consensus(fixture):
    """
    A single-reviewer fixture would leave the interesting commitments -- the
    consensus enum and the agreement score -- pinned at zero on chain.
    """
    assert len(fixture["evidence"]["reviews"]) == 2
    assert fixture["onchain"]["reviewer_count"] == 2
    assert fixture["onchain"]["consensus"] in (1, 2, 3)
    assert fixture["onchain"]["agreement_bps"] > 0


def test_the_fixture_carries_no_source_code_or_secrets(fixture):
    text = json.dumps(fixture["evidence"])
    assert "@@" not in text          # no diff hunks
    assert "summary" not in text     # no review prose
    assert "sk-" not in text         # no API keys
