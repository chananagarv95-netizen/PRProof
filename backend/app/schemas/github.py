from pydantic import BaseModel, Field
from typing import Optional

class PRFile(BaseModel):
    filename: str
    status: str  # added, modified, removed, renamed
    additions: int = 0
    deletions: int = 0
    changes: int = 0
    patch: Optional[str] = None  # the diff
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
    created_at: str
    updated_at: str
    commits: int = 0
    additions: int = 0
    deletions: int = 0
    changed_files: int = 0
    files: list[PRFile] = []
    url: str
