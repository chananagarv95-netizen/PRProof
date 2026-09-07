from pydantic import BaseModel
from typing import Optional


class PRFile(BaseModel):
    filename: str
    status: str  # added, modified, removed, renamed
    additions: int = 0
    deletions: int = 0
    changes: int = 0
    patch: Optional[str] = None  # None for binary files or diffs GitHub omits
    previous_filename: Optional[str] = None


class PRInfo(BaseModel):
    owner: str
    repo: str
    number: int
    title: str
    description: Optional[str] = None
    author: str
    state: str
    base_branch: str
    head_branch: str
    # Commit SHAs are what bind a review to an exact revision. Without them the
    # evidence cannot be checked against the code that was actually reviewed.
    base_sha: str
    head_sha: str
    created_at: str
    updated_at: str
    commits: int = 0
    additions: int = 0
    deletions: int = 0
    changed_files: int = 0
    files: list[PRFile] = []
    url: str

    # Analysis scope. `files` may be a subset of the PR when limits bite; these
    # fields make that visible instead of silently reviewing part of a PR.
    truncated: bool = False
    omitted_reason: Optional[str] = None

    @property
    def repository(self) -> str:
        return f"{self.owner}/{self.repo}"
