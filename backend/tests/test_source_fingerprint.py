import json
import pathlib

import pytest

from app.schemas.github import PRFile
from app.services.github import GitHubService
from app.services.source_fingerprint import (
    build_source_descriptor,
    compute_diff_hash,
    normalize_diff,
)
from tests.factories import make_pr


def test_diff_hash_is_order_independent():
    pr1 = make_pr()
    pr2 = make_pr(files=list(reversed(make_pr().files)))
    assert compute_diff_hash(pr1) == compute_diff_hash(pr2)


def test_changing_patch_content_changes_the_diff_hash():
    pr = make_pr()
    tampered = make_pr(
        files=[
            PRFile(filename="src/auth.ts", status="modified", additions=30,
                   deletions=5, changes=35, patch="@@ -1 +1 @@\n-old\n+DIFFERENT"),
            pr.files[1],
        ]
    )
    assert compute_diff_hash(pr) != compute_diff_hash(tampered)


def test_source_hash_binds_the_head_commit():
    """The point of the fingerprint: a different revision is a different hash."""
    a = build_source_descriptor(make_pr())
    b = build_source_descriptor(make_pr(head_sha="c" * 40))
    assert a["source_hash"] != b["source_hash"]


def test_source_hash_binds_the_pr_number():
    a = build_source_descriptor(make_pr())
    b = build_source_descriptor(make_pr(number=43))
    assert a["source_hash"] != b["source_hash"]


def test_source_hash_binds_the_repository():
    a = build_source_descriptor(make_pr())
    b = build_source_descriptor(make_pr(repo="gadgets"))
    assert a["source_hash"] != b["source_hash"]


def test_analysis_scope_is_recorded_and_committed_to():
    full = build_source_descriptor(make_pr(changed_files=2, truncated=False))
    partial = build_source_descriptor(
        make_pr(changed_files=31, truncated=True, omitted_reason="file limit reached")
    )
    assert partial["analysis_scope"]["truncated"] is True
    assert partial["analysis_scope"]["files_in_pr"] == 31
    assert full["source_hash"] != partial["source_hash"]


def test_binary_file_presence_is_committed_even_without_a_patch():
    with_binary = make_pr(
        files=make_pr().files
        + [PRFile(filename="logo.png", status="added", patch=None)]
    )
    assert compute_diff_hash(make_pr()) != compute_diff_hash(with_binary)


# --------------------------------------------------------------- cross-language

_FIXTURES = pathlib.Path(__file__).parent / "fixtures"
DIFF_VECTORS = json.loads((_FIXTURES / "diff_vectors.json").read_text("utf-8"))


@pytest.mark.parametrize("vector", DIFF_VECTORS, ids=lambda v: v["name"])
def test_diff_normalization_matches_the_golden_vectors(vector):
    """
    Pins the normalization the browser has to reproduce.

    `frontend/src/lib/github.ts` re-derives `diff_hash` from the raw GitHub
    files endpoint so a verifier can check that the diff the models were shown
    is the diff in the pull request. If the two normalizations differed by a
    field or by sort order, that check would report genuine bundles as
    mismatched -- a false accusation, which is worse than no check at all.
    `frontend/scripts/check-diff.mjs` asserts the same fixture.
    """
    files = [GitHubService._to_file(raw, raw.get("patch")) for raw in vector["files"]]
    pr = make_pr(files=files, changed_files=len(files))
    assert normalize_diff(pr) == vector["normalized"]
    assert compute_diff_hash(pr) == vector["diff_hash"]


def test_diff_vectors_cover_the_cases_that_break_implementations():
    names = {v["name"] for v in DIFF_VECTORS}
    assert {
        "sorted_by_filename",
        "binary_file_has_a_null_patch",
        "unicode_and_newlines_in_patches",
        "empty_pull_request",
    } <= names
