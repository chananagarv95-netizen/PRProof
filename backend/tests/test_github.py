import pytest
from app.services.github import parse_github_pr_url, GitHubService
from app.core.config import Settings

def test_parse_valid_url():
    owner, repo, number = parse_github_pr_url("https://github.com/owner/repo/pull/123")
    assert owner == "owner"
    assert repo == "repo"
    assert number == 123

def test_parse_invalid_urls():
    with pytest.raises(ValueError):
        parse_github_pr_url("https://github.com/owner/repo/issues/123")
        
@pytest.mark.asyncio
async def test_fetch_pr_success(httpx_mock):
    settings = Settings()
    service = GitHubService(settings)
    
    pr_data = {
        "title": "Fix bug",
        "body": "Fixes a bug",
        "user": {"login": "user"},
        "state": "open",
        "base": {"ref": "main"},
        "head": {"ref": "feature"},
        "created_at": "2023-01-01T00:00:00Z",
        "updated_at": "2023-01-01T00:00:00Z"
    }
    
    files_data = [
        {"filename": "file.txt", "status": "modified", "patch": "@@ -1 +1 @@\n-a\n+b"}
    ]
    
    httpx_mock.add_response(url="https://api.github.com/repos/owner/repo/pulls/123", json=pr_data)
    httpx_mock.add_response(url="https://api.github.com/repos/owner/repo/pulls/123/files", json=files_data)
    
    pr_info = await service.fetch_pr_info("https://github.com/owner/repo/pull/123")
    assert pr_info.title == "Fix bug"
    assert pr_info.author == "user"
    assert len(pr_info.files) == 1
    assert pr_info.files[0].filename == "file.txt"

@pytest.mark.asyncio
async def test_fetch_pr_not_found(httpx_mock):
    settings = Settings()
    service = GitHubService(settings)
    httpx_mock.add_response(url="https://api.github.com/repos/owner/repo/pulls/123", status_code=404)
    with pytest.raises(ValueError, match="not found"):
        await service.fetch_pr_info("https://github.com/owner/repo/pull/123")

@pytest.mark.asyncio
async def test_fetch_pr_rate_limited(httpx_mock):
    settings = Settings()
    service = GitHubService(settings)
    httpx_mock.add_response(url="https://api.github.com/repos/owner/repo/pulls/123", status_code=403)
    with pytest.raises(ValueError, match="rate limit"):
        await service.fetch_pr_info("https://github.com/owner/repo/pull/123")
