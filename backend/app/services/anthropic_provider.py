import json
from anthropic import AsyncAnthropic, APIError
from app.schemas.github import PRInfo
from app.schemas.review import ReviewResult
from app.services.ai_provider import AIReviewProvider
from app.core.config import Settings

class AnthropicProvider(AIReviewProvider):
    def __init__(self, settings: Settings):
        self.settings = settings
        self.client = AsyncAnthropic(api_key=self.settings.anthropic_api_key)
        self.model = self.settings.ai_model or "claude-3-5-sonnet-20240620"
        
    @property
    def provider_name(self) -> str:
        return "anthropic"

    async def review(self, pr_info: PRInfo) -> ReviewResult:
        system_prompt = """You are an expert code reviewer. Analyze the pull request for correctness, security, logic errors, error handling, maintainability, and testing.
Provide actionable recommendations. Do not claim tests were run if they were not.
Respond EXACTLY with a JSON matching this schema:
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
            response = await self.client.messages.create(
                model=self.model,
                max_tokens=self.settings.ai_max_tokens,
                system=system_prompt,
                messages=[{"role": "user", "content": prompt}]
            )
            content = response.content[0].text
            try:
                # find first { and last } to extract JSON
                start = content.find('{')
                end = content.rfind('}') + 1
                if start != -1 and end != 0:
                    json_str = content[start:end]
                    data = json.loads(json_str)
                    data["files_analyzed"] = len(pr_info.files)
                    data["model_used"] = self.model
                    data["provider"] = self.provider_name
                    return ReviewResult(**data)
                else:
                    raise ValueError("No JSON object found in response")
            except Exception as e:
                raise ValueError(f"Failed to parse AI response: {e}")
        except Exception as e:
            raise RuntimeError(f"Anthropic API error: {e}")
