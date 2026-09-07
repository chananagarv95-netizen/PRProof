"""
Canonical serialization and hashing.

The entire product rests on one property: two parties who hold the same
evidence must compute the same hash. That means the serialization has to be
byte-for-byte reproducible across languages -- notably Python (backend) and
JavaScript (the browser recomputes the hash for the tamper demo).

Rules, deliberately narrow so both implementations can agree:

  1. Object keys are sorted by Unicode code point.
  2. No insignificant whitespace: separators are "," and ":".
  3. UTF-8 output, NOT ASCII-escaped. Python's ensure_ascii=False and
     JavaScript's JSON.stringify escape exactly the same set of characters
     (the control range plus " and \\), so the byte streams match.
  4. No floats anywhere in a canonical document. IEEE-754 shortest-repr rules
     differ subtly between runtimes, so `assert_no_floats` rejects them at
     construction time. Fractions are carried as integers (e.g. basis points).
  5. Integers are serialized in their plain decimal form, and must fit in the
     range JavaScript represents exactly (|n| <= 2^53 - 1). Python would
     happily print a 30-digit integer that JavaScript renders as "1e+21" and
     cannot even parse back without losing digits, so such values are rejected
     here rather than producing two different hashes for one document.
  6. Every document carries an explicit schema_version.

See docs/VERIFICATION.md for the reproduction procedure.
"""
from __future__ import annotations

import hashlib
import json
from typing import Any


class CanonicalizationError(ValueError):
    """Raised when a document cannot be canonically serialized."""


# The largest integer JavaScript represents exactly. Beyond it, JSON.stringify
# and json.dumps disagree about the text, and JSON.parse silently rounds.
MAX_SAFE_INTEGER = 2**53 - 1


def assert_no_floats(value: Any, path: str = "$") -> None:
    """
    Reject numbers that cannot hash identically in both runtimes.

    A float that survives into an evidence bundle is a latent verification
    failure: the backend and the browser may render it differently and the
    hashes silently diverge. Catching it here turns that into a loud error at
    construction time.

    Integers outside the JavaScript safe range are rejected for the same
    reason. Python prints 10**21 as "1000000000000000000000"; JavaScript prints
    it as "1e+21". Nothing in an evidence bundle needs a number that large, so
    the honest response is to refuse rather than to hash something a verifier
    cannot reproduce.
    """
    if isinstance(value, bool):
        return
    if isinstance(value, float):
        raise CanonicalizationError(
            f"float at {path}: canonical documents must not contain floats "
            f"(carry fractions as integers, e.g. basis points)"
        )
    if isinstance(value, int):
        if abs(value) > MAX_SAFE_INTEGER:
            raise CanonicalizationError(
                f"integer at {path} is outside the range that serializes "
                f"identically in every runtime (|n| <= 2^53 - 1)"
            )
        return
    if isinstance(value, dict):
        for k, v in value.items():
            if not isinstance(k, str):
                raise CanonicalizationError(f"non-string key at {path}: {k!r}")
            assert_no_floats(v, f"{path}.{k}")
    elif isinstance(value, (list, tuple)):
        for i, v in enumerate(value):
            assert_no_floats(v, f"{path}[{i}]")


def canonical_json(document: Any) -> str:
    """Serialize a JSON-compatible document to its canonical string form."""
    assert_no_floats(document)
    return json.dumps(
        document,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
        allow_nan=False,
    )


def sha256_hex(data: str) -> str:
    """0x-prefixed SHA-256 of a UTF-8 string."""
    return "0x" + hashlib.sha256(data.encode("utf-8")).hexdigest()


def canonical_hash(document: Any) -> str:
    """Canonicalize then hash. This is the only hashing entry point used."""
    return sha256_hex(canonical_json(document))


def to_bytes32(hex_hash: str) -> str:
    """
    Normalize a 0x-prefixed SHA-256 digest for EVM `bytes32`.

    SHA-256 is already 32 bytes, so the commitment is the digest itself -- no
    truncation and no re-hashing. Keeping this explicit (rather than letting
    callers slice strings) means the on-chain value and the off-chain value can
    never drift apart.
    """
    h = hex_hash[2:] if hex_hash.startswith("0x") else hex_hash
    if len(h) != 64:
        raise CanonicalizationError(f"expected a 32-byte hex digest, got {len(h)} hex chars")
    int(h, 16)  # raises if not hex
    return "0x" + h.lower()
