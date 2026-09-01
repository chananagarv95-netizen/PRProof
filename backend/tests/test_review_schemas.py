import pytest
from app.schemas.review import ReviewResult, RiskLevel, Finding, Severity, Category, ReviewResponse
from app.schemas.github import PRInfo

def test_valid_review():
    r = ReviewResult(
        summary="Test",
        risk_level=RiskLevel.LOW,
        risk_score=50,
        findings=[]
    )
    assert r.risk_score == 50

def test_invalid_risk_score():
    with pytest.raises(ValueError):
        ReviewResult(
            summary="Test",
            risk_level=RiskLevel.LOW,
            risk_score=101,
            findings=[]
        )

def test_finding_validation():
    f = Finding(
        severity=Severity.HIGH,
        category=Category.SECURITY,
        file="test.py",
        title="Test finding",
        description="Desc",
        recommendation="Fix it"
    )
    assert f.severity == "HIGH"

def test_review_response_complete():
    pr = PRInfo(
        owner="o", repo="r", number=1, title="t", author="a", state="s",
        base_branch="b", head_branch="h", created_at="c", updated_at="u", url="u"
    )
    rev = ReviewResult(summary="s", risk_level=RiskLevel.LOW, risk_score=0)
    resp = ReviewResponse(
        review=rev,
        pr_info=pr,
        review_hash="0x0",
        review_id="id1",
        created_at="time",
        canonical_json="{}"
    )
    assert resp.review_id == "id1"
