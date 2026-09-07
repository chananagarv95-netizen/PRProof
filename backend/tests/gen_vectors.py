"""Generate the golden vectors shared by the Python and TypeScript implementations."""
import io
import json
import sys

sys.path.insert(0, ".")
from app.services.canonical import canonical_json, sha256_hex  # noqa: E402
from app.services.commitments import derive_from_bundle  # noqa: E402

CTRL = "a" + chr(1) + "b"

DOCS = [
    {"name": "empty_object", "document": {}},
    {"name": "key_ordering", "document": {"b": 1, "a": 2, "A": 3, "_z": 4}},
    {"name": "nested", "document": {"z": {"y": [1, 2, {"b": 1, "a": 2}]}, "a": None}},
    {"name": "types", "document": {"t": True, "f": False, "n": None, "i": 0, "neg": -42}},
    {"name": "unicode", "document": {"cafe": "café", "emoji": "\U0001f510", "cjk": "コード"}},
    {"name": "escapes", "document": {
        "q": 'he said "hi"', "bs": "a\\b", "nl": "a\nb",
        "tab": "a\tb", "cr": "a\rb", "ctrl": CTRL,
    }},
    {"name": "arrays", "document": {"empty": [], "mixed": [1, "two", None, True, []]}},
    {"name": "big_int", "document": {"n": 9007199254740991}},
    # The exact boundary of what both runtimes serialize identically. Anything
    # larger is rejected rather than hashed; see canonical.assert_no_floats.
    {"name": "safe_int_bounds", "document": {"max": 9007199254740991,
                                             "min": -9007199254740991, "zero": 0}},
    # Keys outside the BMP. Python sorts by code point; JavaScript's default
    # sort compares UTF-16 code units, which orders an emoji *before* U+FFFF.
    # Pinning this stops the two from silently disagreeing about key order.
    {"name": "astral_key_ordering", "document": {
        "\uffff": 1, "\U0001f510": 2, "\U00010000": 3, "z": 4, "\u00e9": 5,
    }},
    {"name": "evidence_like", "document": {
        "schema_version": "1.0",
        "created_at": "2026-01-03T10:00:00Z",
        "source": {
            "provider": "github", "repository": "acme/widgets", "pull_request": 42,
            "base_commit": "a" * 40, "head_commit": "b" * 40,
            "diff_hash": "0x" + "1" * 64, "source_hash": "0x" + "2" * 64,
            "analysis_scope": {"files_in_pr": 31, "files_analyzed": 18,
                               "truncated": True, "omitted_reason": "file limit reached"},
        },
        "reviews": [
            {"role": "A", "provider": "anthropic", "model": "m1", "risk_level": "HIGH",
             "risk_score": 74, "findings_count": 4, "review_hash": "0x" + "3" * 64},
            {"role": "B", "provider": "gemini", "model": "m2", "risk_level": "MEDIUM",
             "risk_score": 59, "findings_count": 2, "review_hash": "0x" + "4" * 64},
        ],
        "consensus": {"risk_agreement": False, "agreement_bps": 6800, "verdict": "PARTIAL"},
        "final_risk": "HIGH",
    }},
]

vectors = [
    {
        "name": d["name"],
        "document": d["document"],
        "canonical": canonical_json(d["document"]),
        "hash": sha256_hex(canonical_json(d["document"])),
    }
    for d in DOCS
]

with io.open("tests/fixtures/canonical_vectors.json", "w", encoding="utf-8") as fh:
    fh.write(json.dumps(vectors, indent=2, ensure_ascii=False) + "\n")

print("wrote", len(vectors), "vectors")


# ---------------------------------------------------------------- commitments
#
# A verifier holding only a bundle must derive the same commitments the backend
# handed the wallet. These vectors pin the TypeScript mirror in
# frontend/src/lib/commitments.ts to this implementation.

_EVIDENCE_LIKE = next(d for d in DOCS if d["name"] == "evidence_like")["document"]


def _bundle(**overrides):
    b = json.loads(json.dumps(_EVIDENCE_LIKE))
    b.update(overrides)
    return b


COMMITMENT_DOCS = [
    {"name": "two_reviewers_partial", "bundle": _bundle()},
    {
        "name": "single_reviewer",
        "bundle": _bundle(
            reviews=[_EVIDENCE_LIKE["reviews"][0]],
            consensus={"verdict": "SINGLE_REVIEWER", "method": "deterministic-v1"},
        ),
    },
    {
        "name": "strong_consensus",
        "bundle": _bundle(
            consensus={"risk_agreement": True, "agreement_bps": 9100, "verdict": "STRONG"}
        ),
    },
    {
        "name": "disagreement",
        "bundle": _bundle(
            consensus={"risk_agreement": False, "agreement_bps": 2200, "verdict": "DISAGREEMENT"}
        ),
    },
    {
        "name": "unknown_verdict_falls_back_to_single",
        "bundle": _bundle(consensus={"verdict": "TOTALLY_NEW", "agreement_bps": 9900}),
    },
    {
        "name": "unicode_repository",
        "bundle": _bundle(
            source={**_EVIDENCE_LIKE["source"], "repository": "café/wídgets"},
            schema_version="2.7",
        ),
    },
]

commitment_vectors = []
for d in COMMITMENT_DOCS:
    bundle = d["bundle"]
    evidence_hash = sha256_hex(canonical_json(bundle))
    commitment_vectors.append({
        "name": d["name"],
        "bundle": bundle,
        "evidence_hash": evidence_hash,
        "derived": derive_from_bundle(bundle, evidence_hash),
    })

with io.open("tests/fixtures/commitment_vectors.json", "w", encoding="utf-8") as fh:
    fh.write(json.dumps(commitment_vectors, indent=2, ensure_ascii=False) + "\n")

print("wrote", len(commitment_vectors), "commitment vectors")


# ------------------------------------------------------------ diff normalization
#
# `frontend/src/lib/github.ts` re-derives source.diff_hash in the browser from
# the raw GitHub files endpoint, so that a verifier can check that the diff the
# models were shown is the diff in the pull request. That is only a real check
# if its normalization is identical to the backend's -- otherwise a genuine
# bundle reads as a mismatch. These vectors carry raw GitHub payloads and the
# diff hash this implementation produces for them.

from app.schemas.github import PRFile  # noqa: E402
from app.services.github import GitHubService  # noqa: E402
from app.services.source_fingerprint import compute_diff_hash, normalize_diff  # noqa: E402


class _Files:
    """Minimal stand-in for PRInfo: compute_diff_hash only reads `.files`."""

    def __init__(self, files: list[PRFile]):
        self.files = files


DIFF_DOCS = [
    {"name": "empty_pull_request", "files": []},
    {
        "name": "single_file",
        "files": [{"filename": "src/auth.ts", "status": "modified", "additions": 3,
                   "deletions": 1, "changes": 4, "patch": "@@ -1 +1 @@\n-a\n+b"}],
    },
    {
        "name": "sorted_by_filename",
        # Deliberately out of order: both sides must sort before hashing.
        "files": [
            {"filename": "z.py", "status": "added", "patch": "@@ +1 @@\n+z"},
            {"filename": "a.py", "status": "modified", "patch": "@@ -1 +1 @@\n-a\n+A"},
            {"filename": "M.py", "status": "removed", "patch": "@@ -1 @@\n-m"},
        ],
    },
    {
        "name": "binary_file_has_a_null_patch",
        "files": [
            {"filename": "logo.png", "status": "added"},
            {"filename": "src/a.ts", "status": "modified", "patch": "@@ -1 +1 @@\n+x"},
        ],
    },
    {
        "name": "unicode_and_newlines_in_patches",
        "files": [
            {"filename": "docs/café.md", "status": "modified",
             "patch": "@@ -1 +1 @@\n-caf\u00e9\n+caf\u00e9 \U0001f510\r\n"},
        ],
    },
    {
        "name": "renamed_file",
        "files": [
            {"filename": "src/new.ts", "status": "renamed",
             "previous_filename": "src/old.ts", "patch": "@@ -1 +1 @@\n-old\n+new"},
        ],
    },
]

diff_vectors = []
for d in DIFF_DOCS:
    files = [GitHubService._to_file(raw, raw.get("patch")) for raw in d["files"]]
    diff_vectors.append({
        "name": d["name"],
        "files": d["files"],
        "normalized": normalize_diff(_Files(files)),
        "diff_hash": compute_diff_hash(_Files(files)),
    })

with io.open("tests/fixtures/diff_vectors.json", "w", encoding="utf-8") as fh:
    fh.write(json.dumps(diff_vectors, indent=2, ensure_ascii=False) + "\n")

print("wrote", len(diff_vectors), "diff vectors")
