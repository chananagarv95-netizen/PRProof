from __future__ import annotations

from google import genai
from google.genai import types as genai_types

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

DEFAULT_MODEL = "gemini-2.0-flash"


class GeminiProvider(AIReviewProvider):
    def __init__(self, settings: Settings, model: str | None = None):
        if not settings.google_ai_api_key:
            raise AIProviderError("GOOGLE_AI_API_KEY is not set")
        self.settings = settings
        self.client = genai.Client(api_key=settings.google_ai_api_key)
        self._model = model or settings.gemini_model or DEFAULT_MODEL

    @property
    def provider_name(self) -> str:
        return "gemini"

    @property
    def model_name(self) -> str:
        return self._model

    async def review(self, pr_info: PRInfo, role: str = "A") -> ReviewResult:
        system = prompts.system_prompt_for(role)
        user = prompts.build_user_message(pr_info)

        last_error: Exception | None = None
        for _ in range(self.settings.ai_max_attempts):
            try:
                response = await self.client.aio.models.generate_content(
                    model=self._model,
                    contents=user,
                    config=genai_types.GenerateContentConfig(
                        system_instruction=system,
                        max_output_tokens=self.settings.ai_max_tokens,
                        response_mime_type="application/json",
                    ),
                )
            except Exception as e:
                raise AIProviderError(f"Gemini API error: {e}") from e

            try:
                raw = extract_json_object(response.text or "")
                return build_review(raw, pr_info, self.provider_name, self._model, role)
            except Exception as e:
                last_error = e
                user = (
                    prompts.build_user_message(pr_info)
                    + f"\n\nYour previous response was rejected: {e}. "
                    "Respond with a single valid JSON object matching the schema."
                )

        raise AIProviderError(
            f"model output failed schema validation after "
            f"{self.settings.ai_max_attempts} attempts: {last_error}"
        )
