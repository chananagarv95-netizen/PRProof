from __future__ import annotations

import hashlib
from enum import Enum
from typing import Any, Optional

from pydantic import BaseModel, Field, field_validator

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


class TestStatus(str, Enum):
    # PRProof performs static review only; it never executes repository code.
    # NOT_EXECUTED is the honest default and the only value a reviewer may use
    # to describe *our* test running, because we do not run tests.
    NOT_EXECUTED = "NOT_EXECUTED"
    PASS = "PASS"
    FAIL = "FAIL"
    UNKNOWN = "UNKNOWN"


class Finding(BaseModel):
    severity: Severity
    category: Category
    file: str = Field(max_length=500)
    line: Optional[int] = Field(default=None, ge=0)
    title: str = Field(max_length=300)
    description: str = Field(max_length=4000)
    recommendation: str = Field(max_length=4000)

    @property
    def finding_id(self) -> str:
        """
        Content-derived identifier.

        Deterministic rather than random so the same finding produces the same
        id on every run, which keeps evidence bundles reproducible.
        """
        material = f"{self.file}|{self.line}|{self.category.value}|{self.title}"
        return hashlib.sha256(material.encode("utf-8")).hexdigest()[:16]


class TestAssessment(BaseModel):
    status: TestStatus = TestStatus.NOT_EXECUTED
    reason: str = Field(
        default="PRProof performs static review only and did not execute any tests.",
        max_length=1000,
    )


class ReviewResult(BaseModel):
    """A single reviewer's structured output. Model output must validate here."""

    summary: str = Field(max_length=4000)
    risk_level: RiskLevel
    risk_score: int = Field(ge=0, le=100)
    findings: list[Finding] = Field(default_factory=list, max_length=100)
    test_assessment: TestAssessment = Field(default_factory=TestAssessment)
    files_analyzed: int = 0
    model_used: str = ""
    provider: str = ""
    # "A" = primary reviewer, "B" = independent adversarial reviewer.
    role: str = "A"

    @field_validator("findings")
    @classmethod
    def _cap_findings(cls, v: list[Finding]) -> list[Finding]:
        return v

    def content_document(self) -> dict[str, Any]:
        """
        The part of a review that is hashed.

        Excludes bookkeeping that does not describe the judgement (role,
        files_analyzed) so the review hash is a hash of the opinion itself.
        """
        return {
            "summary": self.summary,
            "risk_level": self.risk_level.value,
            "risk_score": self.risk_score,
            "findings": [
                {
                    "id": f.finding_id,
                    "severity": f.severity.value,
                    "category": f.category.value,
                    "file": f.file,
                    "line": f.line,
                    "title": f.title,
                    "description": f.description,
                    "recommendation": f.recommendation,
                }
                for f in self.findings
            ],
            "test_assessment": {
                "status": self.test_assessment.status.value,
                "reason": self.test_assessment.reason,
            },
            "provider": self.provider,
            "model": self.model_used,
        }


class ReviewSummary(BaseModel):
    """Per-reviewer entry inside the evidence bundle and the API response."""

    role: str
    provider: str
    model: str
    risk_level: RiskLevel
    risk_score: int
    findings_count: int
    review_hash: str


class EvidenceBundle(BaseModel):
    """The canonical document that gets hashed and anchored."""

    schema_version: str
    created_at: str
    source: dict
    reviews: list[dict]
    consensus: dict
    final_risk: RiskLevel


class ReviewResponse(BaseModel):
    review_id: str
    created_at: str
    pr_info: PRInfo

    review_a: ReviewResult
    review_b: Optional[ReviewResult] = None

    consensus: Optional[dict] = None
    consensus_detail: Optional[dict] = None

    evidence: dict
    evidence_canonical_json: str
    evidence_hash: str

    # Values the wallet passes to the contract, derived server-side so the
    # client cannot silently anchor something other than what it displayed.
    onchain: dict

    notes: list[str] = Field(default_factory=list)


class VerifyRequest(BaseModel):
    review_id: Optional[str] = None
    evidence: Optional[dict] = None
    evidence_canonical_json: Optional[str] = None


class VerifyResponse(BaseModel):
    review_id: Optional[str]
    computed_hash: str
    stored_hash: Optional[str] = None
    matches_stored: Optional[bool] = None
    onchain_checked: bool = False
    onchain_hash: Optional[str] = None
    matches_onchain: Optional[bool] = None
    verdict: str
    detail: str
