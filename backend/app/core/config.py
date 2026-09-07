from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "PRProof API"
    debug: bool = False

    # ---------------------------------------------------------------- AI
    ai_provider: Literal["anthropic", "gemini"] = "anthropic"
    anthropic_api_key: str = ""
    google_ai_api_key: str = ""
    ai_model: str = ""          # primary model; provider default when empty
    gemini_model: str = ""
    reviewer_b_model: str = ""  # optional distinct model for the second reviewer
    ai_max_tokens: int = 4096
    ai_timeout: int = 120
    ai_max_attempts: int = 2    # schema-repair retries, not blind retries
    enable_second_review: bool = True

    # ------------------------------------------------------------ GitHub
    github_token: str = ""      # optional; raises the 60/hr anonymous limit
    github_api_base: str = "https://api.github.com"
    github_timeout: float = 30.0

    # ----------------------------------------------------------- Storage
    database_url: str = "sqlite+aiosqlite:///./prproof.db"
    storage_provider: Literal["local"] = "local"

    # -------------------------------------------------------------- HTTP
    # Both spellings of the dev origin: a browser treats http://localhost:3000
    # and http://127.0.0.1:3000 as different origins, and a reader who opens
    # the one that is not listed sees "cannot reach the API" for what is
    # actually a CORS refusal.
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    max_request_bytes: int = 2_000_000

    # ------------------------------------------------------- Cost limits
    # A global character budget for the whole diff, not per file: a per-file cap
    # multiplied by the file ceiling is not a bound on anything.
    max_diff_size: int = 120_000
    max_files: int = 60

    # -------------------------------------------------------- Blockchain
    # Read-only; the backend never holds a private key. Anchoring is performed
    # by the user's wallet in the browser.
    chain_id: int = 11155111  # Sepolia
    contract_address: str = ""
