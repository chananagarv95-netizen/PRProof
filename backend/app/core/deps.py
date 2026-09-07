"""
Dependency wiring.

Providers are built lazily per request rather than at import time. The previous
version constructed the AI client while the module was being imported, so the
whole application failed to import when no API key was present -- which also
made every test import the real client.
"""
from __future__ import annotations

from functools import lru_cache

from app.core.config import Settings
from app.services.github import GitHubService
from app.services.storage import SQLiteStorage


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


@lru_cache(maxsize=1)
def get_storage() -> SQLiteStorage:
    return SQLiteStorage(get_settings())


@lru_cache(maxsize=1)
def get_github_service() -> GitHubService:
    return GitHubService(get_settings())
