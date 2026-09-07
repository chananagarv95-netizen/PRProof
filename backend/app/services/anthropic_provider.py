from __future__ import annotations

import anthropic
from anthropic import AsyncAnthropic

from app.core.config import Settings
from app.schemas.github import PRInfo
from app.schemas.review import ReviewResult
from app.services import prompts
from app.services.ai_provider import (
    AIProviderError,
    AIReviewProvider,
    build_review,
    extract_json_object,
)

DEFAULT_MODEL = "claude-sonnet-4-5"


class AnthropicProvider(AIReviewProvider):
    def __init__(self, settings: Settings, model: str | None = None):
        if not settings.anthropic_api_key:
            raise AIProviderError("ANTHROPIC_API_KEY is not set")
        self.settings = settings
        self.client = AsyncAnthropic(
            api_key=settings.anthropic_api_key, timeout=float(settings.ai_timeout)
        )
        self._model = model or settings.ai_model or DEFAULT_MODEL

    @property
    def provider_name(self) -> str:
        return "anthropic"

    @property
    def model_name(self) -> str:
        return self._model

    async def review(self, pr_info: PRInfo, role: str = "A") -> ReviewResult:
        system = prompts.system_prompt_for(role)
        user = prompts.build_user_message(pr_info)

        last_error: Exception | None = None
        for attempt in range(self.settings.ai_max_attempts):
            try:
                response = await self.client.messages.create(
                    model=self._model,
                    max_tokens=self.settings.ai_max_tokens,
                    system=system,
                    messages=[{"role": "user", "content": user}],
                )
            except anthropic.APIStatusError as e:
                raise AIProviderError(f"Anthropic API error {e.status_code}") from e
            except anthropic.APIError as e:
                raise AIProviderError(f"Anthropic API error: {e}") from e

            text = "".join(
                block.text for block in response.content if getattr(block, "type", "") == "text"
            )
            try:
                raw = extract_json_object(text)
                return build_review(raw, pr_info, self.provider_name, self._model, role)
            except Exception as e:  # schema or parse failure -> retry once
                last_error = e
                user = (
                    prompts.build_user_message(pr_info)
                    + f"\n\nYour previous response was rejected: {e}. "
                    "Respond with a single valid JSON object matching the schema, and nothing else."
                )

        raise AIProviderError(
            f"model output failed schema validation after "
            f"{self.settings.ai_max_attempts} attempts: {last_error}"
        )
