"""
GitHub ingestion.

Only the public REST API is used, and only for the three read endpoints needed
to describe a pull request. The PR URL is parsed into (owner, repo, number) and
those components are re-inserted into a fixed API base -- the user-supplied URL
is never fetched directly, which keeps this path free of SSRF.
"""
from __future__ import annotations

import re
from typing import Tuple

import httpx
from pydantic import ValidationError

from app.core.config import Settings
from app.schemas.github import PRFile, PRInfo

# Anchored, and deliberately strict about the owner/repo character classes that
# GitHub actually permits, so nothing exotic reaches the API URL.
_PR_URL_RE = re.compile(
    r"^https?://(?:www\.)?github\.com/"
    r"(?P<owner>[A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))/"
    r"(?P<repo>[A-Za-z0-9._-]{1,100})/"
    r"pull/(?P<number>\d{1,10})"
    r"(?:/[A-Za-z0-9._/-]*)?/?$"
)


class GitHubError(ValueError):
    """A problem attributable to the request or to GitHub, not to our code."""


def parse_github_pr_url(url: str) -> Tuple[str, str, int]:
    """Parse a PR URL into its components, rejecting anything else."""
    if not isinstance(url, str) or len(url) > 500:
        raise GitHubError("Invalid GitHub PR URL")
    match = _PR_URL_RE.match(url.strip())
    if not match:
        raise GitHubError(
            "Invalid GitHub PR URL. Expected "
            "https://github.com/<owner>/<repo>/pull/<number>"
        )
    number = int(match.group("number"))
    if number <= 0:
        raise GitHubError("Pull request number must be positive")
    return match.group("owner"), match.group("repo"), number


class GitHubService:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.headers = {
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "PRProof",
        }
        if self.settings.github_token:
            self.headers["Authorization"] = f"Bearer {self.settings.github_token}"

    async def _get(self, client: httpx.AsyncClient, url: str, **kwargs):
        try:
            response = await client.get(url, headers=self.headers, **kwargs)
        except httpx.TimeoutException as e:
            # A timeout is not a bug in this service, and it must not surface as
            # a 500: the caller can retry, and needs to be told that.
            raise GitHubError(
                f"GitHub did not respond within {self.settings.github_timeout:g}s. Try again."
            ) from e
        except httpx.RequestError as e:
            raise GitHubError(f"Could not reach the GitHub API: {e.__class__.__name__}") from e

        if response.status_code == 404:
            raise GitHubError("Pull request not found, or the repository is private.")
        if response.status_code == 401:
            raise GitHubError(
                "GitHub rejected the credentials. Check GITHUB_TOKEN, or unset it "
                "to use anonymous access."
            )
        if response.status_code in (403, 429):
            remaining = response.headers.get("x-ratelimit-remaining")
            if remaining == "0":
                raise GitHubError(
                    "GitHub API rate limit exceeded. Set GITHUB_TOKEN to raise the limit."
                )
            raise GitHubError("GitHub denied the request (403). The repository may be private.")
        if response.status_code >= 500:
            raise GitHubError(
                f"GitHub is returning errors right now ({response.status_code}). "
                "This is upstream, not your pull request."
            )
        if response.status_code >= 400:
            raise GitHubError(f"GitHub API error {response.status_code}")
        return response

    @staticmethod
    def _json(response: httpx.Response):
        """
        Decode a GitHub response body.

        A body that is not JSON means something other than the API answered --
        a proxy, a captive portal, an error page. That is a bad upstream
        response, not an internal failure, so it is reported as such.
        """
        try:
            return response.json()
        except ValueError as e:
            raise GitHubError("GitHub returned a response that was not JSON.") from e

    async def fetch_pr_info(self, url: str) -> PRInfo:
        owner, repo, number = parse_github_pr_url(url)
        base = self.settings.github_api_base.rstrip("/")
        api_url = f"{base}/repos/{owner}/{repo}/pulls/{number}"

        async with httpx.AsyncClient(timeout=self.settings.github_timeout) as client:
            pr_data = self._json(await self._get(client, api_url))
            if not isinstance(pr_data, dict):
                raise GitHubError("GitHub returned an unexpected pull request payload.")
            files_data = await self._fetch_all_files(client, api_url)

        files, truncated, reason = self._apply_analysis_budget(files_data)

        # The commit SHAs are what bind the review to a revision, so a payload
        # without them cannot produce honest evidence. Missing fields are
        # reported as a bad upstream response rather than raising a KeyError
        # that would reach the caller as an opaque 500.
        try:
            base = pr_data["base"]
            head = pr_data["head"]
            return PRInfo(
                owner=owner,
                repo=repo,
                number=number,
                title=pr_data.get("title") or "",
                description=pr_data.get("body"),
                author=(pr_data.get("user") or {}).get("login", "unknown"),
                state=pr_data.get("state", "unknown"),
                base_branch=base["ref"],
                head_branch=head["ref"],
                base_sha=base["sha"],
                head_sha=head["sha"],
                created_at=pr_data["created_at"],
                updated_at=pr_data["updated_at"],
                commits=pr_data.get("commits", 0),
                additions=pr_data.get("additions", 0),
                deletions=pr_data.get("deletions", 0),
                changed_files=pr_data.get("changed_files", 0),
                files=files,
                url=f"https://github.com/{owner}/{repo}/pull/{number}",
                truncated=truncated,
                omitted_reason=reason,
            )
        except (KeyError, TypeError, ValidationError) as e:
            raise GitHubError(
                f"GitHub returned a pull request payload PRProof could not read: {e}"
            ) from e

    async def _fetch_all_files(self, client: httpx.AsyncClient, api_url: str) -> list[dict]:
        """Page through the files endpoint up to the configured file ceiling."""
        collected: list[dict] = []
        page = 1
        per_page = 100
        while len(collected) < self.settings.max_files and page <= 10:
            response = await self._get(
                client, f"{api_url}/files", params={"per_page": per_page, "page": page}
            )
            batch = self._json(response)
            if not batch:
                break
            if not isinstance(batch, list):
                raise GitHubError("GitHub returned an unexpected file list payload.")
            collected.extend(item for item in batch if isinstance(item, dict))
            if len(batch) < per_page:
                break
            page += 1
        return collected

    def _apply_analysis_budget(self, files_data: list[dict]) -> tuple[list[PRFile], bool, str | None]:
        """
        Fit the diff inside the configured budget, and say so when it does not.

        The budget is global rather than per-file: a per-file cap multiplied by
        the file ceiling is not a bound on anything useful. Files are taken in
        the order GitHub returns them until the character budget is spent.
        """
        files: list[PRFile] = []
        truncated = False
        reasons: list[str] = []
        budget = self.settings.max_diff_size
        total_files = len(files_data)

        for index, raw in enumerate(files_data):
            if index >= self.settings.max_files:
                truncated = True
                reasons.append(
                    f"file limit reached ({self.settings.max_files} of {total_files} files analyzed)"
                )
                break

            patch = raw.get("patch")
            if patch is None:
                # Binary content, or a diff GitHub declined to render. Recorded
                # so its presence is still committed to, but nothing is invented.
                files.append(self._to_file(raw, None))
                continue

            if budget <= 0:
                truncated = True
                reasons.append("diff character budget exhausted")
                break

            if len(patch) > budget:
                patch = patch[:budget] + "\n... [truncated by PRProof: diff budget exhausted]"
                truncated = True
                reasons.append(f"patch for {raw.get('filename')} truncated")
                budget = 0
            else:
                budget -= len(patch)

            files.append(self._to_file(raw, patch))

        return files, truncated, "; ".join(reasons) if reasons else None

    @staticmethod
    def _to_file(raw: dict, patch: str | None) -> PRFile:
        filename = raw.get("filename")
        if not isinstance(filename, str) or not filename:
            raise GitHubError("GitHub returned a changed file without a filename.")
        return PRFile(
            filename=filename,
            status=raw.get("status", "modified"),
            additions=raw.get("additions", 0),
            deletions=raw.get("deletions", 0),
            changes=raw.get("changes", 0),
            patch=patch,
            previous_filename=raw.get("previous_filename"),
        )
