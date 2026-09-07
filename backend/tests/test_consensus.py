from app.schemas.review import RiskLevel, Severity
from app.services import consensus
from tests.factories import make_finding, make_review


def test_identical_reviews_produce_strong_consensus():
    a = make_review("A")
    b = make_review("B")
    result = consensus.analyze(a, b)
    assert result["risk_agreement"] is True
    assert result["shared_findings"] == 1
    assert result["reviewer_a_only"] == 0
    assert result["reviewer_b_only"] == 0
    assert result["verdict"] == "STRONG"
    assert result["agreement_bps"] == 10000


def test_risk_disagreement_is_reported_not_hidden():
    a = make_review("A", risk_level=RiskLevel.HIGH, risk_score=74)
    b = make_review("B", risk_level=RiskLevel.MEDIUM, risk_score=52)
    result = consensus.analyze(a, b)
    assert result["risk_agreement"] is False
    assert result["risk_a"] == "HIGH"
    assert result["risk_b"] == "MEDIUM"
    assert result["risk_distance"] == 1
    assert result["verdict"] in ("PARTIAL", "DISAGREEMENT")


def test_distant_risk_levels_are_a_disagreement():
    a = make_review("A", risk_level=RiskLevel.CRITICAL)
    b = make_review("B", risk_level=RiskLevel.LOW, findings=[])
    assert consensus.analyze(a, b)["verdict"] == "DISAGREEMENT"


def test_findings_in_different_files_do_not_match():
    a = make_review("A", findings=[make_finding(file="src/auth.ts")])
    b = make_review("B", findings=[make_finding(file="src/other.ts")])
    result = consensus.analyze(a, b)
    assert result["shared_findings"] == 0
    assert result["reviewer_a_only"] == 1
    assert result["reviewer_b_only"] == 1


def test_nearby_lines_are_treated_as_the_same_finding():
    a = make_review("A", findings=[make_finding(line=42)])
    b = make_review("B", findings=[make_finding(line=45)])
    assert consensus.analyze(a, b)["shared_findings"] == 1


def test_distant_lines_in_the_same_file_are_separate_findings():
    a = make_review("A", findings=[make_finding(line=10, title="SQL injection in query builder",
                                                description="Unsanitized input concatenated into SQL")])
    b = make_review("B", findings=[make_finding(line=900, title="Missing rate limit on endpoint",
                                                description="No throttling applied to the handler")])
    assert consensus.analyze(a, b)["shared_findings"] == 0


def test_matching_is_one_to_one():
    """Two A-findings must not both consume the same B-finding."""
    a = make_review("A", findings=[make_finding(line=42), make_finding(line=43)])
    b = make_review("B", findings=[make_finding(line=42)])
    result = consensus.analyze(a, b)
    assert result["shared_findings"] == 1
    assert result["reviewer_a_only"] == 1
    assert result["reviewer_b_only"] == 0


def test_severity_disagreement_lowers_the_score():
    a = make_review("A", findings=[make_finding(severity=Severity.CRITICAL)])
    b = make_review("B", findings=[make_finding(severity=Severity.LOW)])
    agree = consensus.analyze(make_review("A"), make_review("B"))
    disagree = consensus.analyze(a, b)
    assert disagree["severity_agreements"] == 0
    assert disagree["agreement_bps"] < agree["agreement_bps"]


def test_result_contains_no_floats():
    """The consensus block is embedded in a canonical document."""
    from app.services.canonical import assert_no_floats

    assert_no_floats(consensus.analyze(make_review("A"), make_review("B")))


def test_analysis_is_deterministic():
    a, b = make_review("A"), make_review("B")
    assert consensus.analyze(a, b) == consensus.analyze(a, b)


def test_empty_reviews_do_not_crash():
    a = make_review("A", findings=[], risk_level=RiskLevel.LOW, risk_score=5)
    b = make_review("B", findings=[], risk_level=RiskLevel.LOW, risk_score=8)
    result = consensus.analyze(a, b)
    assert result["shared_findings"] == 0
    assert result["verdict"] == "STRONG"


def test_detail_breaks_out_shared_and_unique_findings():
    a = make_review("A", findings=[make_finding(), make_finding(file="src/x.ts", line=1)])
    b = make_review("B", findings=[make_finding()])
    detail = consensus.shared_finding_detail(a, b)
    assert len(detail["shared"]) == 1
    assert len(detail["reviewer_a_only"]) == 1
    assert len(detail["reviewer_b_only"]) == 0
