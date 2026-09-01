import re
import httpx
from typing import Tuple
from app.schemas.github import PRInfo, PRFile
from app.core.config import Settings

def parse_github_pr_url(url: str) -> Tuple[str, str, int]:
    pattern = r"https?://(?:www\.)?github\.com/([^/]+)/([^/]+)/pull/(\d+)/?"
    match = re.match(pattern, url)
    if not match:
        raise ValueError("Invalid GitHub PR URL")
    owner, repo, number = match.groups()
    return owner, repo, int(number)

class GitHubService:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.headers = {
            "Accept": "application/vnd.github.v3+json",
            "User-Agent": "PRProof-API"
        }
        if self.settings.github_token:
            self.headers["Authorization"] = f"Bearer {self.settings.github_token}"
            
    async def fetch_pr_info(self, url: str) -> PRInfo:
        owner, repo, number = parse_github_pr_url(url)
        api_url = f"{self.settings.github_api_base}/repos/{owner}/{repo}/pulls/{number}"
        files_url = f"{api_url}/files"
        
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(api_url, headers=self.headers)
            if response.status_code == 404:
                raise ValueError("Pull Request not found")
            if response.status_code == 403:
                raise ValueError("GitHub API rate limit exceeded")
            response.raise_for_status()
            
            pr_data = response.json()
            
            # Fetch files
            files_response = await client.get(files_url, headers=self.headers)
            files_response.raise_for_status()
            files_data = files_response.json()
            
            pr_files = []
            for i, file_data in enumerate(files_data):
                if i >= self.settings.max_files:
                    break
                
                patch = file_data.get("patch")
                if patch and len(patch) > self.settings.max_diff_size:
                    patch = patch[:self.settings.max_diff_size] + "\n... (truncated)"
                    
                pr_files.append(PRFile(
                    filename=file_data["filename"],
                    status=file_data["status"],
                    additions=file_data.get("additions", 0),
                    deletions=file_data.get("deletions", 0),
                    changes=file_data.get("changes", 0),
                    patch=patch,
                    previous_filename=file_data.get("previous_filename")
                ))
            
            return PRInfo(
                owner=owner,
                repo=repo,
                number=number,
                title=pr_data["title"],
                description=pr_data.get("body"),
                author=pr_data["user"]["login"],
                state=pr_data["state"],
                base_branch=pr_data["base"]["ref"],
                head_branch=pr_data["head"]["ref"],
                created_at=pr_data["created_at"],
                updated_at=pr_data["updated_at"],
                commits=pr_data.get("commits", 0),
                additions=pr_data.get("additions", 0),
                deletions=pr_data.get("deletions", 0),
                changed_files=pr_data.get("changed_files", 0),
                files=pr_files,
                url=url
            )
