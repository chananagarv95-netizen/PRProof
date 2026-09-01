import json
from google import genai
from google.genai import types
from app.schemas.github import PRInfo
from app.schemas.review import ReviewResult
from app.services.ai_provider import AIReviewProvider
from app.core.config import Settings


class GeminiProvider(AIReviewProvider):
    def __init__(self, settings: Settings):
        self.settings = settings
        self.client = genai.Client(api_key=self.settings.google_ai_api_key)
        self.model_name = self.settings.ai_model or "gemini-2.0-flash"

    @property
    def provider_name(self) -> str:
        return "gemini"

    async def review(self, pr_info: PRInfo) -> ReviewResult:
        system_prompt = """You are an expert code reviewer. Analyze the pull request for correctness, security, logic errors, error handling, maintainability, and testing.
Provide actionable recommendations. Do not claim tests were run if they were not.
Respond EXACTLY with a JSON object (no markdown fences, no extra text) matching this schema:
{
  "summary": "string",
  "risk_level": "CRITICAL" | "HIGH" | "MEDIUM" | "LOW",
  "risk_score": int (0-100),
  "findings": [
    {
      "severity": "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO",
      "category": "SECURITY" | "BUG" | "LOGIC" | "ERROR_HANDLING" | "PERFORMANCE" | "MAINTAINABILITY" | "TESTING" | "STYLE",
      "file": "string",
      "line": int or null,
      "title": "string",
      "description": "string",
      "recommendation": "string"
    }
  ],
  "test_assessment": {
    "status": "NOT_EXECUTED" | "PASS" | "FAIL" | "UNKNOWN",
    "reason": "string"
  }
}"""

        prompt = f"PR Title: {pr_info.title}\nDescription: {pr_info.description}\n\nFiles:\n"
        for f in pr_info.files:
            prompt += f"\n--- {f.filename} ({f.status}) ---\n{f.patch}\n"

        try:
            response = self.client.models.generate_content(
                model=self.model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    max_output_tokens=self.settings.ai_max_tokens,
                ),
            )
            content = response.text
            try:
                start = content.find("{")
                end = content.rfind("}") + 1
                if start != -1 and end != 0:
                    json_str = content[start:end]
                    data = json.loads(json_str)
                    data["files_analyzed"] = len(pr_info.files)
                    data["model_used"] = self.model_name
                    data["provider"] = self.provider_name
                    return ReviewResult(**data)
                else:
                    raise ValueError("No JSON object found in response")
            except (json.JSONDecodeError, ValueError) as e:
                raise ValueError(f"Failed to parse AI response: {e}")
        except ValueError:
            raise
        except Exception as e:
            raise RuntimeError(f"Gemini API error: {e}")
