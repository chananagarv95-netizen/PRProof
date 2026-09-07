"""
Consensus engine: a deterministic comparison of two independent reviews.

This layer is intentionally *not* an LLM. Asking a third model whether two
other models agree would just add a third opinion to adjudicate. Everything
here is arithmetic over the two structured reviews, so the same pair of reviews
always produces the same consensus block -- which is what makes it hashable
evidence rather than another judgement call.

The agreement score is an analytical heuristic, not a probability. It is
labelled as such everywhere it surfaces.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

from app.schemas.review import Finding, ReviewResult

# --------------------------------------------------------------------- config

# Weights for the three components of the agreement score. They sum to 1.0.
W_RISK = 0.35
W_OVERLAP = 0.45
W_SEVERITY = 0.20

# A candidate pair is treated as the same finding at or above this similarity.
MATCH_THRESHOLD = 0.62

# Risk levels ordered so a numeric distance is meaningful.
RISK_ORDER = {"LOW": 0, "MEDIUM": 1, "HIGH": 2, "CRITICAL": 3}
SEVERITY_ORDER = {"INFO": 0, "LOW": 1, "MEDIUM": 2, "HIGH": 3, "CRITICAL": 4}

_TOKEN_RE = re.compile(r"[a-z0-9]+")
_STOPWORDS = {
    "the", "a", "an", "is", "are", "was", "were", "be", "been", "being", "to",
    "of", "in", "on", "at", "for", "with", "and", "or", "not", "this", "that",
    "these", "those", "it", "its", "as", "by", "from", "can", "could", "may",
    "might", "should", "would", "will", "if", "when", "which", "there", "here",
}


def _tokens(text: str) -> set[str]:
    return {t for t in _TOKEN_RE.findall((text or "").lower()) if t not in _STOPWORDS and len(t) > 2}


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a and not b:
        return 0.0
    union = a | b
    if not union:
        return 0.0
    return len(a & b) / len(union)


def _file_similarity(a: str, b: str) -> float:
    """Exact path is the strong signal; a shared basename is a weak one."""
    if a == b:
        return 1.0
    if a.split("/")[-1] == b.split("/")[-1]:
        return 0.6
    return 0.0


def _line_similarity(a: int | None, b: int | None) -> float:
    """
    Line proximity, tolerant by design.

    Two reviewers describing the same defect routinely anchor it a few lines
    apart, so exactness here would suppress genuine agreement. A missing line
    number is treated as neutral rather than as disagreement.
    """
    if a is None or b is None:
        return 0.5
    delta = abs(a - b)
    if delta <= 5:
        return 1.0
    if delta <= 25:
        return 0.5
    return 0.0


def finding_similarity(a: Finding, b: Finding) -> float:
    """Weighted similarity in [0, 1] between two findings."""
    file_s = _file_similarity(a.file, b.file)
    if file_s == 0.0:
        # Different files: treat as different findings regardless of wording.
        return 0.0
    line_s = _line_similarity(a.line, b.line)
    cat_s = 1.0 if a.category == b.category else 0.0
    text_s = _jaccard(
        _tokens(f"{a.title} {a.description}"),
        _tokens(f"{b.title} {b.description}"),
    )
    return 0.34 * file_s + 0.16 * line_s + 0.20 * cat_s + 0.30 * text_s


@dataclass
class MatchedPair:
    index_a: int
    index_b: int
    similarity: float
    severity_agreement: bool


def match_findings(a: list[Finding], b: list[Finding]) -> tuple[list[MatchedPair], list[int], list[int]]:
    """
    Greedy one-to-one matching, highest similarity first.

    Greedy rather than optimal (Hungarian) assignment: with the handful of
    findings a PR review produces the difference is negligible, and greedy is
    deterministic, trivially auditable and has no dependency.
    """
    candidates: list[tuple[float, int, int]] = []
    for i, fa in enumerate(a):
        for j, fb in enumerate(b):
            s = finding_similarity(fa, fb)
            if s >= MATCH_THRESHOLD:
                candidates.append((s, i, j))

    # Sort by similarity desc, then by indices so ties resolve deterministically.
    candidates.sort(key=lambda t: (-t[0], t[1], t[2]))

    used_a: set[int] = set()
    used_b: set[int] = set()
    pairs: list[MatchedPair] = []
    for s, i, j in candidates:
        if i in used_a or j in used_b:
            continue
        used_a.add(i)
        used_b.add(j)
        pairs.append(MatchedPair(i, j, s, a[i].severity == b[j].severity))

    only_a = [i for i in range(len(a)) if i not in used_a]
    only_b = [j for j in range(len(b)) if j not in used_b]
    return pairs, only_a, only_b


def _risk_component(a: ReviewResult, b: ReviewResult) -> float:
    """1.0 for identical risk, decaying with the distance between levels."""
    da = RISK_ORDER[a.risk_level.value]
    db = RISK_ORDER[b.risk_level.value]
    distance = abs(da - db)
    return max(0.0, 1.0 - distance / 3.0)


def analyze(review_a: ReviewResult, review_b: ReviewResult) -> dict:
    """
    Compare two independent reviews.

    Returns a plain dict of integers, strings and booleans -- no floats -- so it
    can be embedded directly in a canonical evidence bundle. The agreement score
    is expressed in basis points (6800 == 68.00%).
    """
    pairs, only_a, only_b = match_findings(review_a.findings, review_b.findings)

    shared = len(pairs)
    total_distinct = shared + len(only_a) + len(only_b)

    risk_component = _risk_component(review_a, review_b)
    overlap_component = (shared / total_distinct) if total_distinct else 1.0
    if shared:
        severity_component = sum(1 for p in pairs if p.severity_agreement) / shared
    else:
        # No shared findings: severity agreement is undefined. Fall back to the
        # overlap component rather than inventing agreement out of nothing.
        severity_component = overlap_component

    score = (
        W_RISK * risk_component
        + W_OVERLAP * overlap_component
        + W_SEVERITY * severity_component
    )
    agreement_bps = int(round(score * 10000))

    risk_agreement = review_a.risk_level == review_b.risk_level
    risk_distance = abs(
        RISK_ORDER[review_a.risk_level.value] - RISK_ORDER[review_b.risk_level.value]
    )

    if risk_agreement and agreement_bps >= 8000:
        verdict = "STRONG"
    elif risk_distance >= 2 or agreement_bps < 4500:
        verdict = "DISAGREEMENT"
    else:
        verdict = "PARTIAL"

    return {
        "risk_agreement": risk_agreement,
        "risk_a": review_a.risk_level.value,
        "risk_b": review_b.risk_level.value,
        "risk_distance": risk_distance,
        "risk_score_a": review_a.risk_score,
        "risk_score_b": review_b.risk_score,
        "shared_findings": shared,
        "reviewer_a_only": len(only_a),
        "reviewer_b_only": len(only_b),
        "severity_agreements": sum(1 for p in pairs if p.severity_agreement),
        "agreement_bps": agreement_bps,
        "verdict": verdict,
        "method": "deterministic-v1",
    }


def shared_finding_detail(review_a: ReviewResult, review_b: ReviewResult) -> dict:
    """
    Presentation-side breakdown for the consensus UI.

    Kept separate from `analyze` because it carries free text, which belongs in
    the API response but not in the hashed consensus block.
    """
    pairs, only_a, only_b = match_findings(review_a.findings, review_b.findings)
    return {
        "shared": [
            {
                "similarity_bps": int(round(p.similarity * 10000)),
                "severity_agreement": p.severity_agreement,
                "a": review_a.findings[p.index_a].model_dump(mode="json"),
                "b": review_b.findings[p.index_b].model_dump(mode="json"),
            }
            for p in pairs
        ],
        "reviewer_a_only": [review_a.findings[i].model_dump(mode="json") for i in only_a],
        "reviewer_b_only": [review_b.findings[j].model_dump(mode="json") for j in only_b],
    }
