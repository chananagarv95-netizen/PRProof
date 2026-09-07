import os
import tempfile

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.core import deps
from app.schemas.review import RiskLevel
from app.services.ai_provider import AIReviewProvider


@pytest.fixture(autouse=True)
def isolated_storage(monkeypatch):
    """Each test gets its own database file; caches are cleared between tests."""
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{path}")
    deps.get_settings.cache_clear()
    deps.get_storage.cache_clear()
    deps.get_github_service.cache_clear()
    yield
    deps.get_settings.cache_clear()
    deps.get_storage.cache_clear()
    deps.get_github_service.cache_clear()
    os.unlink(path)


@pytest_asyncio.fixture
async def client():
    from app.main import app

    await deps.get_storage().initialize()
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://testserver"
    ) as c:
        yield c


class _StubProvider(AIReviewProvider):
    """
    Deterministic stand-in for a real model.

    Used only so the surrounding pipeline can be tested without network calls
    or spend. No production code path can reach this class.
    """

    def __init__(self, name: str, model: str, risk: RiskLevel, score: int, findings: int):
        self._name, self._model = name, model
        self._risk, self._score, self._findings = risk, score, findings

    @property
    def provider_name(self) -> str:
        return self._name

    @property
    def model_name(self) -> str:
        return self._model

    async def review(self, pr_info, role: str = "A"):
        from tests.factories import make_finding, make_review

        findings = [make_finding(line=40 + i * 100) for i in range(self._findings)]
        return make_review(
            role=role, provider=self._name, model_used=self._model,
            risk_level=self._risk, risk_score=self._score, findings=findings,
        )


@pytest.fixture
def stub_reviewers(monkeypatch):
    """Two reviewers that genuinely disagree, exercising the consensus path."""
    a = _StubProvider("stub-a", "stub-model-a", RiskLevel.HIGH, 74, 2)
    b = _StubProvider("stub-b", "stub-model-b", RiskLevel.MEDIUM, 52, 1)
    monkeypatch.setattr(
        "app.api.review_routes.create_reviewer_pair", lambda settings: (a, b)
    )
    return a, b
