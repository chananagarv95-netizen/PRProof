"""AI reviewer abstraction and shared response handling."""
from __future__ import annotations

import json
from abc import ABC, abstractmethod

from app.schemas.github import PRInfo
from app.schemas.review import ReviewResult


class AIProviderError(RuntimeError):
    """The provider could not produce a usable review."""


class AIReviewProvider(ABC):
    @property
    @abstractmethod
    def provider_name(self) -> str: ...

    @property
    @abstractmethod
    def model_name(self) -> str: ...

    @abstractmethod
    async def review(self, pr_info: PRInfo, role: str = "A") -> ReviewResult:
        """Produce a schema-valid review, or raise AIProviderError."""


def extract_json_object(text: str) -> dict:
    """
    Pull the JSON object out of a model response.

    Models wrap JSON in prose or fences often enough that a bare json.loads is
    fragile. This tries the whole string first, then a fenced block, then a
    brace-balanced scan -- which, unlike find('{')/rfind('}'), does not break on
    a response that contains two objects or a trailing brace in prose.
    """
    text = (text or "").strip()
    if not text:
        raise AIProviderError("model returned an empty response")

    try:
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    if "```" in text:
        for chunk in text.split("```"):
            chunk = chunk.strip()
            if chunk.startswith("json"):
                chunk = chunk[4:].strip()
            if chunk.startswith("{"):
                try:
                    parsed = json.loads(chunk)
                    if isinstance(parsed, dict):
                        return parsed
                except json.JSONDecodeError:
                    continue

    start = text.find("{")
    while start != -1:
        depth = 0
        in_string = False
        escaped = False
        for i in range(start, len(text)):
            ch = text[i]
            if in_string:
                if escaped:
                    escaped = False
                elif ch == "\\":
                    escaped = True
                elif ch == '"':
                    in_string = False
                continue
            if ch == '"':
                in_string = True
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    try:
                        parsed = json.loads(text[start : i + 1])
                        if isinstance(parsed, dict):
                            return parsed
                    except json.JSONDecodeError:
                        break
        start = text.find("{", start + 1)

    raise AIProviderError("no JSON object found in the model response")


def build_review(
    raw: dict, pr_info: PRInfo, provider: str, model: str, role: str
) -> ReviewResult:
    """
    Validate model output against the schema.

    Provenance fields are set here, not taken from the model: a model must not
    be able to claim it was a different provider or that it analyzed a
    different number of files.
    """
    payload = dict(raw)
    payload["files_analyzed"] = len(pr_info.files)
    payload["provider"] = provider
    payload["model_used"] = model
    payload["role"] = role
    payload.pop("model", None)
    return ReviewResult.model_validate(payload)
