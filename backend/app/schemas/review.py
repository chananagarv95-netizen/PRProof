from pydantic import BaseModel, Field
from typing import Optional
from enum import Enum
from .github import PRInfo

class Severity(str, Enum):
    CRITICAL = "CRITICAL"
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"
    INFO = "INFO"

class Category(str, Enum):
    SECURITY = "SECURITY"
    BUG = "BUG"
    LOGIC = "LOGIC"
    ERROR_HANDLING = "ERROR_HANDLING"
    PERFORMANCE = "PERFORMANCE"
    MAINTAINABILITY = "MAINTAINABILITY"
    TESTING = "TESTING"
    STYLE = "STYLE"

class RiskLevel(str, Enum):
    CRITICAL = "CRITICAL"
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"

class Finding(BaseModel):
    severity: Severity
    category: Category
    file: str
    line: Optional[int] = None
    title: str
    description: str
    recommendation: str

class TestAssessment(BaseModel):
    status: str = "NOT_EXECUTED"  # NOT_EXECUTED, PASS, FAIL, UNKNOWN
    reason: str = "Tests were not executed as part of this review."

class ReviewResult(BaseModel):
    summary: str
    risk_level: RiskLevel
    risk_score: int = Field(ge=0, le=100)
    findings: list[Finding] = []
    test_assessment: TestAssessment = TestAssessment()
    files_analyzed: int = 0
    model_used: str = ""
    provider: str = ""

class ReviewResponse(BaseModel):
    review: ReviewResult
    pr_info: PRInfo  # from github schema
    review_hash: str  # hex string of the canonical hash
    review_id: str  # unique ID for this review
    created_at: str  # ISO timestamp
    canonical_json: str  # the exact JSON that was hashed (for verification)

class VerifyRequest(BaseModel):
    review_id: str
    canonical_json: str  # the review JSON to verify

class VerifyResponse(BaseModel):
    verified: bool
    expected_hash: str  # what's stored
    computed_hash: str  # what we computed from the supplied JSON
    review_id: str
