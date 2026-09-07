import pytest

from app.services.ai_provider import AIProviderError, build_review, extract_json_object
from tests.factories import make_pr

VALID = {
    "summary": "Looks fine.",
    "risk_level": "LOW",
    "risk_score": 12,
    "findings": [],
    "test_assessment": {"status": "NOT_EXECUTED", "reason": "static only"},
}


def test_extracts_bare_json():
    assert extract_json_object('{"a":1}') == {"a": 1}


def test_extracts_json_from_a_markdown_fence():
    assert extract_json_object('Here you go:\n```json\n{"a":1}\n```\nDone.') == {"a": 1}


def test_extracts_json_surrounded_by_prose():
    assert extract_json_object('Sure. {"a":{"b":2}} Hope that helps!') == {"a": {"b": 2}}


def test_brace_inside_a_string_does_not_break_extraction():
    out = extract_json_object('{"note":"a } brace","x":1}')
    assert out["x"] == 1


def test_empty_response_is_an_error():
    with pytest.raises(AIProviderError, match="empty"):
        extract_json_object("")


def test_response_without_json_is_an_error():
    with pytest.raises(AIProviderError, match="no JSON object"):
        extract_json_object("I cannot review this pull request.")


def test_valid_payload_builds_a_review():
    review = build_review(VALID, make_pr(), "anthropic", "m1", "A")
    assert review.risk_level.value == "LOW"
    assert review.provider == "anthropic"
    assert review.role == "A"
    assert review.files_analyzed == 2


def test_provenance_cannot_be_spoofed_by_the_model():
    """A model must not be able to claim it was a different provider."""
    hostile = dict(VALID, provider="trusted-oracle", model_used="gpt-9", files_analyzed=999)
    review = build_review(hostile, make_pr(), "anthropic", "m1", "A")
    assert review.provider == "anthropic"
    assert review.model_used == "m1"
    assert review.files_analyzed == 2


def test_malformed_output_fails_closed():
    from pydantic import ValidationError

    with pytest.raises(ValidationError):
        build_review({"summary": "x"}, make_pr(), "anthropic", "m1", "A")


def test_out_of_range_risk_score_is_rejected():
    from pydantic import ValidationError

    with pytest.raises(ValidationError):
        build_review(dict(VALID, risk_score=250), make_pr(), "anthropic", "m1", "A")


def test_unknown_risk_level_is_rejected():
    from pydantic import ValidationError

    with pytest.raises(ValidationError):
        build_review(dict(VALID, risk_level="SPICY"), make_pr(), "anthropic", "m1", "A")


def test_unknown_finding_category_is_rejected():
    from pydantic import ValidationError

    bad = dict(VALID, findings=[{
        "severity": "HIGH", "category": "VIBES", "file": "a.ts",
        "line": 1, "title": "t", "description": "d", "recommendation": "r",
    }])
    with pytest.raises(ValidationError):
        build_review(bad, make_pr(), "anthropic", "m1", "A")
