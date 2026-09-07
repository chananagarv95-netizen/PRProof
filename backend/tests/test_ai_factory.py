"""
Reviewer selection.

Which provider runs as reviewer B decides how strong the independence claim in
the evidence bundle is, so the selection rules are asserted rather than
assumed. Nothing here performs a network call: only construction is exercised.
"""
import pytest

from app.core.config import Settings
from app.services.ai_factory import (
    available_providers,
    create_ai_provider,
    create_reviewer_pair,
)
from app.services.ai_provider import AIProviderError

ANTHROPIC = {"anthropic_api_key": "test-key-a"}
GEMINI = {"google_ai_api_key": "test-key-g"}


def test_no_credentials_is_an_error_not_a_fabricated_review():
    with pytest.raises(AIProviderError, match="No AI provider credentials"):
        create_reviewer_pair(Settings(anthropic_api_key="", google_ai_api_key=""))


def test_available_providers_reports_only_configured_credentials():
    assert available_providers(Settings(**ANTHROPIC)) == ["anthropic"]
    assert available_providers(Settings(**GEMINI)) == ["gemini"]
    assert available_providers(Settings(**ANTHROPIC, **GEMINI)) == ["anthropic", "gemini"]
    assert available_providers(Settings()) == []


def test_two_providers_give_reviewer_b_a_different_vendor():
    """The strongest independence available: a different company's model."""
    a, b = create_reviewer_pair(Settings(ai_provider="anthropic", **ANTHROPIC, **GEMINI))
    assert a.provider_name == "anthropic"
    assert b is not None and b.provider_name == "gemini"


def test_the_configured_primary_is_honoured_when_both_exist():
    a, b = create_reviewer_pair(Settings(ai_provider="gemini", **ANTHROPIC, **GEMINI))
    assert a.provider_name == "gemini"
    assert b is not None and b.provider_name == "anthropic"


def test_a_primary_without_credentials_falls_back_to_one_that_has_them():
    """Configuring anthropic while only Gemini has a key must not hard-fail."""
    a, b = create_reviewer_pair(Settings(ai_provider="anthropic", **GEMINI))
    assert a.provider_name == "gemini"


def test_one_provider_still_produces_a_second_reviewer_on_the_same_vendor():
    """
    Independence degrades to prompt level, and the route says so.

    The pair is still returned, because an adversarial second pass over the
    same diff has value; what must never happen is presenting it as vendor
    independence. review_routes records that caveat in the bundle's notes.
    """
    a, b = create_reviewer_pair(Settings(**ANTHROPIC))
    assert b is not None
    assert b.provider_name == a.provider_name


def test_a_distinct_reviewer_b_model_is_used_when_configured():
    a, b = create_reviewer_pair(Settings(**ANTHROPIC, reviewer_b_model="claude-opus-4-1"))
    assert b is not None
    assert b.model_name == "claude-opus-4-1"
    assert a.model_name != b.model_name


def test_second_review_can_be_switched_off():
    a, b = create_reviewer_pair(Settings(**ANTHROPIC, enable_second_review=False))
    assert b is None


def test_an_unknown_provider_name_is_rejected():
    with pytest.raises(AIProviderError, match="Unknown AI provider"):
        create_ai_provider(Settings(**ANTHROPIC), name="mystery-llm")


def test_constructing_a_provider_without_its_key_fails_closed():
    with pytest.raises(AIProviderError, match="ANTHROPIC_API_KEY"):
        create_ai_provider(Settings(**GEMINI), name="anthropic")
    with pytest.raises(AIProviderError, match="GOOGLE_AI_API_KEY"):
        create_ai_provider(Settings(**ANTHROPIC), name="gemini")


def test_no_api_key_is_ever_placed_in_an_error_message():
    """An error surfaces to the browser; a key must not travel with it."""
    settings = Settings(anthropic_api_key="sk-ant-secret-value")
    with pytest.raises(AIProviderError) as e:
        create_ai_provider(settings, name="gemini")
    assert "secret-value" not in str(e.value)
