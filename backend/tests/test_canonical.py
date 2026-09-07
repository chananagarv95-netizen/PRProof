import json

import pytest

from app.services.canonical import (
    CanonicalizationError,
    canonical_hash,
    canonical_json,
    sha256_hex,
    to_bytes32,
)


def test_key_order_does_not_change_the_hash():
    a = {"b": 1, "a": 2, "nested": {"z": 1, "y": 2}}
    b = {"a": 2, "nested": {"y": 2, "z": 1}, "b": 1}
    assert canonical_json(a) == canonical_json(b)
    assert canonical_hash(a) == canonical_hash(b)


def test_no_insignificant_whitespace():
    assert canonical_json({"a": 1, "b": [1, 2]}) == '{"a":1,"b":[1,2]}'


def test_unicode_is_not_ascii_escaped():
    # JavaScript's JSON.stringify does not escape non-ASCII either; keeping the
    # two implementations byte-identical is what makes browser verification work.
    assert canonical_json({"k": "café"}) == '{"k":"café"}'


def test_floats_are_rejected():
    with pytest.raises(CanonicalizationError, match="float"):
        canonical_json({"score": 0.68})
    with pytest.raises(CanonicalizationError):
        canonical_json({"nested": [{"x": 1.5}]})


def test_bools_are_not_mistaken_for_floats():
    assert canonical_json({"ok": True}) == '{"ok":true}'


def test_single_character_change_changes_the_hash():
    base = {"risk": "HIGH", "score": 74}
    tampered = {"risk": "HIGl", "score": 74}
    assert canonical_hash(base) != canonical_hash(tampered)


def test_hash_is_deterministic_across_calls():
    doc = {"a": [1, 2, 3], "b": {"c": "d"}}
    assert canonical_hash(doc) == canonical_hash(json.loads(json.dumps(doc)))


def test_sha256_matches_known_vector():
    # Well-known SHA-256 of the empty string.
    assert sha256_hex("") == (
        "0xe3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    )


def test_to_bytes32_does_not_truncate_or_rehash():
    digest = sha256_hex("hello")
    assert to_bytes32(digest) == digest.lower()
    assert len(to_bytes32(digest)) == 66


def test_to_bytes32_rejects_wrong_length():
    with pytest.raises(CanonicalizationError):
        to_bytes32("0xdeadbeef")


def test_integers_beyond_the_javascript_safe_range_are_rejected():
    """
    A number Python and JavaScript print differently must never be hashed.

    Python renders 10**21 as twenty-two digits; JavaScript renders it as
    "1e+21" and cannot parse it back without losing precision. Hashing such a
    document would produce two different digests for one bundle, which is
    exactly the failure the canonical form exists to prevent.
    """
    with pytest.raises(CanonicalizationError, match="2\\^53"):
        canonical_json({"n": 10**21})
    with pytest.raises(CanonicalizationError, match="2\\^53"):
        canonical_json({"a": [1, {"b": -(2**53)}]})


def test_the_safe_integer_boundary_itself_still_hashes():
    """2^53 - 1 is representable in both runtimes, so it must be accepted."""
    assert canonical_json({"n": 2**53 - 1}) == '{"n":9007199254740991}'
    assert canonical_json({"n": -(2**53 - 1)}) == '{"n":-9007199254740991}'


def test_keys_are_sorted_by_code_point_not_utf16_code_unit():
    """
    Pins the ordering the TypeScript mirror had to be taught.

    JavaScript's default sort compares UTF-16 code units, which places an
    astral character (a surrogate pair beginning 0xD83D) *before* U+FFFF.
    Python sorts by code point and places it after. The canonical form follows
    Python, and frontend/src/lib/canonical.ts sorts by code point to match.
    """
    out = canonical_json({"￿": 1, "\U0001f510": 2, "\U00010000": 3})
    assert out.index('"￿"') < out.index('"\U00010000"') < out.index('"\U0001f510"')
