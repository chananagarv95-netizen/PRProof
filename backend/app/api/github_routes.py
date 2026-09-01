from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from app.schemas.github import PRInfo
from app.services.github import GitHubService
from app.core.config import Settings

router = APIRouter()
settings = Settings()
github_service = GitHubService(settings)

class PRRequest(BaseModel):
    url: str

@router.post("/github/pr", response_model=PRInfo)
async def fetch_pr(request: PRRequest):
    try:
        pr_info = await github_service.fetch_pr_info(request.url)
        return pr_info
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
