import pytest

@pytest.mark.asyncio
async def test_health_endpoint(client):
    response = await client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"

@pytest.mark.asyncio
async def test_review_endpoint_invalid_url(client):
    response = await client.post("/api/reviews", json={"pr_url": "invalid_url"})
    assert response.status_code == 400
    assert "Invalid GitHub PR URL" in response.json()["detail"]

@pytest.mark.asyncio
async def test_github_endpoint_valid(client, httpx_mock):
    pr_data = {
        "title": "Fix bug", "body": "", "user": {"login": "user"},
        "state": "open", "base": {"ref": "main"}, "head": {"ref": "feat"},
        "created_at": "", "updated_at": ""
    }
    httpx_mock.add_response(url="https://api.github.com/repos/owner/repo/pulls/123", json=pr_data)
    httpx_mock.add_response(url="https://api.github.com/repos/owner/repo/pulls/123/files", json=[])
    
    response = await client.post("/api/github/pr", json={"url": "https://github.com/owner/repo/pull/123"})
    assert response.status_code == 200
    assert response.json()["title"] == "Fix bug"
