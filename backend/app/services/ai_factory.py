from app.core.config import Settings
from app.services.ai_provider import AIReviewProvider
from app.services.anthropic_provider import AnthropicProvider
from app.services.gemini_provider import GeminiProvider

def create_ai_provider(settings: Settings) -> AIReviewProvider:
    if settings.ai_provider == "anthropic":
        return AnthropicProvider(settings)
    elif settings.ai_provider == "gemini":
        return GeminiProvider(settings)
    raise ValueError(f"Unknown AI provider: {settings.ai_provider}")
