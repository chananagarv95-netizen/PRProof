"""
Provider selection for the two reviewer roles.

Reviewer B is independent by construction: a different provider when one is
configured, otherwise the same provider under a deliberately adversarial system
prompt. Which of those happened is recorded in the evidence bundle (each review
entry carries its own provider and model), so the strength of the independence
claim is always visible rather than assumed.
"""
from __future__ import annotations

from app.core.config import Settings
from app.services.ai_provider import AIProviderError, AIReviewProvider
from app.services.anthropic_provider import AnthropicProvider
from app.services.gemini_provider import GeminiProvider

_PROVIDERS = {"anthropic": AnthropicProvider, "gemini": GeminiProvider}


def create_ai_provider(settings: Settings, name: str | None = None, model: str | None = None) -> AIReviewProvider:
    key = (name or settings.ai_provider).lower()
    cls = _PROVIDERS.get(key)
    if cls is None:
        raise AIProviderError(
            f"Unknown AI provider '{key}'. Available: {', '.join(sorted(_PROVIDERS))}"
        )
    return cls(settings, model=model)


def available_providers(settings: Settings) -> list[str]:
    """Providers whose credentials are actually present."""
    out = []
    if settings.anthropic_api_key:
        out.append("anthropic")
    if settings.google_ai_api_key:
        out.append("gemini")
    return out


def create_reviewer_pair(settings: Settings) -> tuple[AIReviewProvider, AIReviewProvider | None]:
    """
    Build reviewer A and, when possible, an independent reviewer B.

    Returns (A, None) when only one provider is usable; the caller then records
    a single-reviewer bundle rather than pretending a second review happened.
    """
    available = available_providers(settings)
    if not available:
        raise AIProviderError(
            "No AI provider credentials configured. Set ANTHROPIC_API_KEY or GOOGLE_AI_API_KEY."
        )

    primary_name = settings.ai_provider if settings.ai_provider in available else available[0]
    reviewer_a = create_ai_provider(settings, primary_name)

    if not settings.enable_second_review:
        return reviewer_a, None

    others = [p for p in available if p != primary_name]
    if others:
        return reviewer_a, create_ai_provider(settings, others[0])

    # Same provider, adversarial prompt. A distinct model is used when one is
    # configured so the two reviews are not merely two samples of one model.
    secondary_model = settings.reviewer_b_model or None
    return reviewer_a, create_ai_provider(settings, primary_name, model=secondary_model)
