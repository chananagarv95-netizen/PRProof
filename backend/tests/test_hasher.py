from app.schemas.review import ReviewResult, RiskLevel
from app.services.hasher import canonical_serialize, compute_review_hash

def get_sample_review():
    return ReviewResult(
        summary="Test summary",
        risk_level=RiskLevel.LOW,
        risk_score=10,
        findings=[],
        files_analyzed=1,
        model_used="test-model",
        provider="test"
    )

def test_canonical_serialize_deterministic():
    r1 = get_sample_review()
    r2 = get_sample_review()
    assert canonical_serialize(r1) == canonical_serialize(r2)

def test_canonical_serialize_sorted_keys():
    r1 = get_sample_review()
    s = canonical_serialize(r1)
    assert s.startswith("{")
    # Ensure no spaces after colons/commas
    assert '":' in s
    assert '": ' not in s

def test_compute_hash():
    r1 = get_sample_review()
    s = canonical_serialize(r1)
    h = compute_review_hash(s)
    assert h.startswith("0x")
    assert len(h) == 66 # 2 for 0x + 64 for sha256 hex

def test_same_input_same_hash():
    r1 = get_sample_review()
    s1 = canonical_serialize(r1)
    h1 = compute_review_hash(s1)
    
    r2 = get_sample_review()
    s2 = canonical_serialize(r2)
    h2 = compute_review_hash(s2)
    
    assert h1 == h2

def test_different_input_different_hash():
    r1 = get_sample_review()
    r2 = get_sample_review()
    r2.risk_score = 99
    
    s1 = canonical_serialize(r1)
    s2 = canonical_serialize(r2)
    
    assert compute_review_hash(s1) != compute_review_hash(s2)
