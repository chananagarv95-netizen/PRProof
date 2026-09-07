from fastapi import APIRouter

from app.core.deps import get_settings
from app.services.ai_factory import available_providers
from app.services.evidence import SCHEMA_VERSION

router = APIRouter()


@router.get("/health")
async def health():
    """
    Liveness plus an honest capability report.

    The UI uses this to say what is actually configured rather than offering
    actions that cannot work.
    """
    settings = get_settings()
    providers = available_providers(settings)
    return {
        "status": "ok",
        "evidence_schema_version": SCHEMA_VERSION,
        "capabilities": {
            "ai_providers_configured": providers,
            "second_review_available": settings.enable_second_review and len(providers) >= 1,
            "independent_provider_available": len(providers) >= 2,
            "github_token_configured": bool(settings.github_token),
            "contract_address_configured": bool(settings.contract_address),
            "chain_id": settings.chain_id,
        },
    }
