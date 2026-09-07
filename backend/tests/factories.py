"""Deterministic fixtures. Test-only; no production path uses these."""
from __future__ import annotations

from app.schemas.github import PRFile, PRInfo
from app.schemas.review import (
    Category,
    Finding,
    ReviewResult,
    RiskLevel,
    Severity,
    TestAssessment,
    TestStatus,
)


def make_pr(**overrides) -> PRInfo:
    data = dict(
        owner="acme",
        repo="widgets",
        number=42,
        title="Add token refresh",
        description="Refreshes the auth token before expiry.",
        author="octocat",
        state="open",
        base_branch="main",
        head_branch="feat/refresh",
        base_sha="a" * 40,
        head_sha="b" * 40,
        created_at="2026-01-01T00:00:00Z",
        updated_at="2026-01-02T00:00:00Z",
        commits=2,
        additions=40,
        deletions=8,
        changed_files=2,
        files=[
            PRFile(filename="src/auth.ts", status="modified", additions=30,
                   deletions=5, changes=35, patch="@@ -1 +1 @@\n-old\n+new"),
            PRFile(filename="src/util.ts", status="added", additions=10,
                   deletions=3, changes=13, patch="@@ -0,0 +1 @@\n+helper"),
        ],
        url="https://github.com/acme/widgets/pull/42",
    )
    data.update(overrides)
    return PRInfo(**data)


def make_finding(**overrides) -> Finding:
    data = dict(
        severity=Severity.HIGH,
        category=Category.SECURITY,
        file="src/auth.ts",
        line=42,
        title="Token stored without expiry check",
        description="The refreshed token is written to storage without validating exp.",
        recommendation="Validate the exp claim before persisting the token.",
    )
    data.update(overrides)
    return Finding(**data)


def make_review(role: str = "A", **overrides) -> ReviewResult:
    data = dict(
        summary="Auth refresh looks mostly sound but misses an expiry check.",
        risk_level=RiskLevel.HIGH,
        risk_score=74,
        findings=[make_finding()],
        test_assessment=TestAssessment(status=TestStatus.NOT_EXECUTED, reason="static review only"),
        files_analyzed=2,
        model_used="test-model",
        provider="test",
        role=role,
    )
    data.update(overrides)
    return ReviewResult(**data)
