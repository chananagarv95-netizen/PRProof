from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.core.deps import get_github_service
from app.schemas.github import PRInfo
from app.services.github import GitHubError

router = APIRouter()


class PRRequest(BaseModel):
    url: str = Field(max_length=500)


@router.post("/github/pr", response_model=PRInfo)
async def fetch_pr(request: PRRequest) -> PRInfo:
    try:
        return await get_github_service().fetch_pr_info(request.url)
    except GitHubError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
