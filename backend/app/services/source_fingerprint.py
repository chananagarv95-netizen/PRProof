"""
Source integrity: binding a review to the exact code it reviewed.

Hashing the model's answer alone proves nothing useful -- someone could claim
"this AI reviewed PR #42" while the review was actually produced against a
different revision. The fingerprint below commits to the *input* side: the
repository, the pull request number, both commit SHAs, and a normalized form
of the diff that was actually sent to the model.

Normalization rules (documented so a third party can reproduce them):

  * Files are sorted by filename (Unicode code point order).
  * Only fields that affect what the model saw are included: filename, status,
    and the patch text. Additions/deletions counts are metadata, not content.
  * A file with no patch (binary, or a diff GitHub declined to render) is
    recorded with patch=null so its presence is still committed to.
  * Patch text is committed to verbatim, including line endings.

`analysis_scope` records what was actually sent versus what the PR contains,
so a truncated analysis can never be presented as a complete one.
"""
from __future__ import annotations

from app.schemas.github import PRInfo
from app.services.canonical import canonical_hash, canonical_json


def normalize_diff(pr: PRInfo) -> list[dict]:
    """Deterministic, content-bearing representation of the analyzed diff."""
    return [
        {
            "filename": f.filename,
            "status": f.status,
            "patch": f.patch,
        }
        for f in sorted(pr.files, key=lambda f: f.filename)
    ]


def compute_diff_hash(pr: PRInfo) -> str:
    """Hash of the normalized diff that was placed in front of the model."""
    return canonical_hash(normalize_diff(pr))


def build_source_descriptor(pr: PRInfo) -> dict:
    """
    The source half of the evidence bundle.

    `source_hash` covers this whole descriptor, so it changes if the repository,
    the PR number, either commit, the diff, or the analysis scope changes.
    """
    descriptor = {
        "provider": "github",
        "repository": f"{pr.owner}/{pr.repo}",
        "pull_request": pr.number,
        "base_commit": pr.base_sha,
        "head_commit": pr.head_sha,
        "diff_hash": compute_diff_hash(pr),
        "analysis_scope": {
            "files_in_pr": pr.changed_files,
            "files_analyzed": len(pr.files),
            "truncated": pr.truncated,
            "omitted_reason": pr.omitted_reason,
        },
    }
    descriptor["source_hash"] = canonical_hash(descriptor)
    return descriptor


def describe_normalization() -> str:
    """Human-readable description emitted into the API for reproducibility."""
    return (
        "diff_hash = SHA-256(canonical_json([{filename,status,patch} for each "
        "analyzed file, sorted by filename])). source_hash = SHA-256("
        "canonical_json(source descriptor without source_hash))."
    )
