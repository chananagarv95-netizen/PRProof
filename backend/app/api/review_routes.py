import uuid
from datetime import datetime
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from app.schemas.review import ReviewResponse, VerifyRequest, VerifyResponse
from app.services.github import GitHubService
from app.services.ai_factory import create_ai_provider
from app.services.hasher import canonical_serialize, compute_review_hash
from app.services.storage import SQLiteStorage
from app.core.config import Settings

router = APIRouter()
settings = Settings()
github_service = GitHubService(settings)
ai_provider = create_ai_provider(settings)
storage = SQLiteStorage(settings)

class ReviewRequest(BaseModel):
    pr_url: str

@router.post("/reviews", response_model=ReviewResponse)
async def create_review(request: ReviewRequest):
    try:
        # 1. Fetch PR
        pr_info = await github_service.fetch_pr_info(request.pr_url)
        
        # 2. Run AI Review
        review_result = await ai_provider.review(pr_info)
        
        # 3. Hash
        canonical_json = canonical_serialize(review_result)
        review_hash = compute_review_hash(canonical_json)
        
        # 4. Construct Response
        review_id = str(uuid.uuid4())
        response = ReviewResponse(
            review=review_result,
            pr_info=pr_info,
            review_hash=review_hash,
            review_id=review_id,
            created_at=datetime.utcnow().isoformat() + "Z",
            canonical_json=canonical_json
        )
        
        # 5. Store
        await storage.store_review(review_id, response.model_dump())
        
        return response
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/reviews/{review_id}", response_model=ReviewResponse)
async def get_review(review_id: str):
    data = await storage.get_review(review_id)
    if not data:
        raise HTTPException(status_code=404, detail="Review not found")
    return ReviewResponse(**data)

@router.post("/reviews/verify", response_model=VerifyResponse)
async def verify_review(request: VerifyRequest):
    data = await storage.get_review(request.review_id)
    if not data:
        raise HTTPException(status_code=404, detail="Review not found")
        
    expected_hash = data.get("review_hash")
    computed_hash = compute_review_hash(request.canonical_json)
    
    return VerifyResponse(
        verified=(expected_hash == computed_hash),
        expected_hash=expected_hash,
        computed_hash=computed_hash,
        review_id=request.review_id
    )
