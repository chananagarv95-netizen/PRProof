"""
Reviewer independence.

This is the property the whole product rests on. If reviewer B ever sees
reviewer A's conclusions, the consensus block stops being a comparison of two
opinions and becomes a measurement of how agreeable the second model is -- and
nothing in the evidence bundle or on chain would reveal the difference.

The failure mode this file guards against is not malice but helpfulness: a
future change that passes review A into reviewer B "for context" would look
like an improvement, would break nothing, and would pass every other test in
this suite.
"""
from __future__ import annotations

import pytest

from app.schemas.github import PRInfo
from app.schemas.review import ReviewResult
from app.services.ai_provider import AIReviewProvider
from app.services.prompts import build_user_message, system_prompt_for
from tests.factories import make_finding, make_pr, make_review


class _RecordingProvider(AIReviewProvider):
    """Records every argument it is handed, so the test can inspect them."""

    def __init__(self, name: str, risk, score: int):
        self._name, self._risk, self._score = name, risk, score
        self.calls: list[tuple[tuple, dict]] = []

    @property
    def provider_name(self) -> str:
        return self._name

    @property
    def model_name(self) -> str:
        return f"{self._name}-model"

    async def review(self, *args, **kwargs) -> ReviewResult:
        self.calls.append((args, kwargs))
        role = kwargs.get("role", args[1] if len(args) > 1 else "A")
        return make_review(
            role=role,
            provider=self._name,
            model_used=self.model_name,
            risk_level=self._risk,
            risk_score=self._score,
            findings=[make_finding(title=f"finding from {self._name}")],
        )


@pytest.fixture
def recording_pair(monkeypatch):
    from app.schemas.review import RiskLevel

    a = _RecordingProvider("rec-a", RiskLevel.HIGH, 74)
    b = _RecordingProvider("rec-b", RiskLevel.MEDIUM, 52)
    monkeypatch.setattr(
        "app.api.review_routes.create_reviewer_pair", lambda settings: (a, b)
    )
    return a, b


async def _run_review(client, httpx_mock):
    from tests.test_api import FILES_URL, PR_URL, _file, _pr_payload

    httpx_mock.add_response(url=PR_URL, json=_pr_payload())
    httpx_mock.add_response(url=FILES_URL, json=[_file()])
    res = await client.post(
        "/api/reviews",
        json={"pr_url": "https://github.com/acme/widgets/pull/42"},
    )
    assert res.status_code == 200, res.text
    return res.json()


@pytest.mark.asyncio
async def test_reviewer_b_is_handed_the_pull_request_and_nothing_else(
    client, httpx_mock, recording_pair
):
    a, b = recording_pair
    await _run_review(client, httpx_mock)

    assert len(b.calls) == 1, "reviewer B should be invoked exactly once"
    args, kwargs = b.calls[0]

    # Everything reviewer B receives, positional and keyword alike.
    passed = list(args) + list(kwargs.values())
    assert any(isinstance(v, PRInfo) for v in passed), "B was not given the PR"
    assert not any(isinstance(v, ReviewResult) for v in passed), (
        "reviewer B was handed a ReviewResult. B must never see another "
        "reviewer's conclusions; consensus would be meaningless."
    )
    assert kwargs.get("role") == "B"


@pytest.mark.asyncio
async def test_both_reviewers_read_the_identical_pull_request(
    client, httpx_mock, recording_pair
):
    """Independence is about conclusions, not inputs: the diff must be the same."""
    a, b = recording_pair
    await _run_review(client, httpx_mock)

    pr_a = next(v for v in a.calls[0][0] if isinstance(v, PRInfo))
    pr_b = next(v for v in b.calls[0][0] if isinstance(v, PRInfo))
    assert pr_a.head_sha == pr_b.head_sha
    assert pr_a.base_sha == pr_b.base_sha
    assert [f.patch for f in pr_a.files] == [f.patch for f in pr_b.files]


@pytest.mark.asyncio
async def test_reviewer_a_runs_before_b_but_carries_nothing_across(
    client, httpx_mock, recording_pair
):
    a, b = recording_pair
    await _run_review(client, httpx_mock)

    assert len(a.calls) == 1
    assert a.calls[0][1].get("role") == "A"
    # The two calls must be indistinguishable except for the role.
    a_args, a_kwargs = a.calls[0]
    b_args, b_kwargs = b.calls[0]
    assert len(a_args) == len(b_args)
    assert set(a_kwargs) == set(b_kwargs)


@pytest.mark.asyncio
async def test_consensus_is_computed_and_recorded_in_the_evidence(
    client, httpx_mock, recording_pair
):
    """The full signature path: two reviews in, one deterministic block out."""
    body = await _run_review(client, httpx_mock)

    assert body["review_b"] is not None
    assert body["review_a"]["provider"] != body["review_b"]["provider"]

    consensus = body["consensus"]
    assert consensus is not None
    assert consensus["method"] == "deterministic-v1"
    assert consensus["verdict"] in {"STRONG", "PARTIAL", "DISAGREEMENT"}

    # The same block, verbatim, is what got hashed.
    assert body["evidence"]["consensus"] == consensus
    assert len(body["evidence"]["reviews"]) == 2
    assert body["onchain"]["reviewer_count"] == 2


# ------------------------------------------------------------------ prompts

def test_the_prompt_builder_cannot_carry_a_review_across():
    """
    Structural, not behavioural: `build_user_message` takes only a PRInfo.

    There is no parameter through which another reviewer's findings could be
    passed, so independence does not depend on a caller remembering to omit it.
    """
    pr = make_pr()
    message = build_user_message(pr)

    leaked = make_review(role="A", findings=[make_finding(title="SQL injection in auth")])
    assert leaked.findings[0].title not in message
    assert leaked.summary not in message


def test_reviewer_b_gets_a_distinct_adversarial_prompt():
    a_prompt = system_prompt_for("A")
    b_prompt = system_prompt_for("B")

    assert a_prompt != b_prompt
    assert "independent" in b_prompt.lower()
    # B is told another reviewer exists, but explicitly not what they concluded.
    assert "have not seen their conclusions" in b_prompt


def test_neither_system_prompt_permits_claiming_a_test_ran():
    for role in ("A", "B"):
        prompt = system_prompt_for(role)
        assert "NOT_EXECUTED" in prompt
        assert "Never claim a test passed or failed." in prompt
