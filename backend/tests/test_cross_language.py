"""
Golden vectors for canonical serialization.

These same vectors are checked against the TypeScript implementation by
`npm run check:canonical` in the frontend. If the two ever diverge, browser
verification would silently disagree with the backend -- so a divergence must
fail the build rather than a demo.
"""
import json
import pathlib

import pytest

from app.services.canonical import canonical_json, sha256_hex
from app.services.commitments import derive_from_bundle

_FIXTURES = pathlib.Path(__file__).parent / "fixtures"
VECTORS = json.loads((_FIXTURES / "canonical_vectors.json").read_text("utf-8"))
COMMITMENT_VECTORS = json.loads((_FIXTURES / "commitment_vectors.json").read_text("utf-8"))


@pytest.mark.parametrize("vector", VECTORS, ids=lambda v: v["name"])
def test_python_matches_the_golden_vectors(vector):
    assert canonical_json(vector["document"]) == vector["canonical"]
    assert sha256_hex(vector["canonical"]) == vector["hash"]


def test_vectors_cover_the_risky_cases():
    names = {v["name"] for v in VECTORS}
    # Unicode and escaping are where two JSON implementations most often differ.
    assert {"unicode", "escapes", "key_ordering", "evidence_like"} <= names


@pytest.mark.parametrize("vector", COMMITMENT_VECTORS, ids=lambda v: v["name"])
def test_python_matches_the_golden_commitment_vectors(vector):
    """
    Pins commitment derivation across languages.

    frontend/scripts/check-commitments.mjs runs the TypeScript mirror against
    this same fixture. If the two disagree, a browser doing standalone
    verification would compute commitments that no attestation matches and
    report genuine evidence as unanchored.
    """
    assert derive_from_bundle(vector["bundle"], vector["evidence_hash"]) == vector["derived"]


def test_commitment_vectors_cover_every_consensus_outcome():
    codes = {v["derived"]["consensus"] for v in COMMITMENT_VECTORS}
    assert codes == {0, 1, 2, 3}, "a consensus enum value is unpinned across languages"
