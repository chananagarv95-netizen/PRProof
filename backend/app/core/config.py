from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    app_name: str = "PRProof API"
    debug: bool = False

    # AI Provider
    ai_provider: str = "anthropic"  # or "gemini"
    anthropic_api_key: str = ""
    google_ai_api_key: str = ""
    ai_model: str = ""  # defaults per provider
    ai_max_tokens: int = 4096
    ai_timeout: int = 120

    # GitHub
    github_token: str = ""  # optional, for private repos
    github_api_base: str = "https://api.github.com"

    # Storage
    database_url: str = "sqlite+aiosqlite:///./prproof.db"
    storage_provider: str = "local"  # or "ipfs"

    # CORS
    cors_origins: list[str] = ["http://localhost:3000"]

    # Rate limiting
    max_diff_size: int = 100000  # chars
    max_files: int = 50
