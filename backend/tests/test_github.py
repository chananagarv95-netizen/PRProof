import httpx
import pytest

from app.core.config import Settings
from app.services.github import GitHubError, GitHubService, parse_github_pr_url


class TestUrlParsing:
    def test_parses_a_standard_pr_url(self):
        assert parse_github_pr_url("https://github.com/acme/widgets/pull/42") == ("acme", "widgets", 42)

    def test_accepts_trailing_segments_and_slash(self):
        assert parse_github_pr_url("https://github.com/acme/widgets/pull/42/files")[2] == 42
        assert parse_github_pr_url("https://github.com/acme/widgets/pull/42/")[2] == 42

    def test_accepts_www_and_http(self):
        assert parse_github_pr_url("http://www.github.com/a/b/pull/1")[0] == "a"

    def test_accepts_dots_and_dashes_in_repo_names(self):
        assert parse_github_pr_url("https://github.com/my-org/my.repo_v2/pull/7")[1] == "my.repo_v2"

    @pytest.mark.parametrize(
        "url",
        [
            "not a url",
            "",
            "https://github.com/acme/widgets",
            "https://github.com/acme/widgets/issues/42",
            "https://gitlab.com/acme/widgets/pull/42",
            "https://github.com/acme/widgets/pull/abc",
            # Host confusion: the domain must be github.com itself.
            "https://github.com.evil.tld/acme/widgets/pull/42",
            "https://evil.tld/https://github.com/acme/widgets/pull/42",
        ],
    )
    def test_rejects_bad_input(self, url):
        with pytest.raises(GitHubError):
            parse_github_pr_url(url)

    def test_rejects_absurdly_long_input(self):
        with pytest.raises(GitHubError):
            parse_github_pr_url("https://github.com/a/b/pull/1" + "x" * 600)


PR_URL = "https://api.github.com/repos/acme/widgets/pulls/42"
FILES_URL = PR_URL + "/files?per_page=100&page=1"


def _pr_payload(**over):
    data = {
        "title": "Fix bug",
        "body": "desc",
        "user": {"login": "octocat"},
        "state": "open",
        "base": {"ref": "main", "sha": "a" * 40},
        "head": {"ref": "feat", "sha": "b" * 40},
        "created_at": "2026-01-01T00:00:00Z",
        "updated_at": "2026-01-02T00:00:00Z",
        "commits": 1,
        "additions": 10,
        "deletions": 2,
        "changed_files": 1,
    }
    data.update(over)
    return data


def _file(name="src/a.ts", patch="@@ -1 +1 @@\n+x", **over):
    d = {"filename": name, "status": "modified", "additions": 1, "deletions": 0,
         "changes": 1, "patch": patch}
    d.update(over)
    return d


class TestFetch:
    @pytest.mark.asyncio
    async def test_fetches_commit_shas(self, httpx_mock):
        httpx_mock.add_response(url=PR_URL, json=_pr_payload())
        httpx_mock.add_response(url=FILES_URL, json=[_file()])

        pr = await GitHubService(Settings()).fetch_pr_info(
            "https://github.com/acme/widgets/pull/42"
        )
        assert pr.base_sha == "a" * 40
        assert pr.head_sha == "b" * 40
        assert pr.repository == "acme/widgets"
        assert pr.truncated is False

    @pytest.mark.asyncio
    async def test_binary_file_keeps_a_null_patch(self, httpx_mock):
        httpx_mock.add_response(url=PR_URL, json=_pr_payload())
        httpx_mock.add_response(
            url=FILES_URL,
            json=[{"filename": "logo.png", "status": "added", "additions": 0,
                   "deletions": 0, "changes": 0}],
        )
        pr = await GitHubService(Settings()).fetch_pr_info(
            "https://github.com/acme/widgets/pull/42"
        )
        assert pr.files[0].patch is None

    @pytest.mark.asyncio
    async def test_file_limit_is_reported_not_silent(self, httpx_mock):
        settings = Settings(max_files=2)
        httpx_mock.add_response(url=PR_URL, json=_pr_payload(changed_files=5))
        httpx_mock.add_response(
            url=FILES_URL,
            json=[_file(f"src/f{i}.ts") for i in range(5)],
        )
        pr = await GitHubService(settings).fetch_pr_info(
            "https://github.com/acme/widgets/pull/42"
        )
        assert len(pr.files) == 2
        assert pr.truncated is True
        assert "file limit" in pr.omitted_reason

    @pytest.mark.asyncio
    async def test_diff_budget_is_global_not_per_file(self, httpx_mock):
        settings = Settings(max_diff_size=50, max_files=10)
        httpx_mock.add_response(url=PR_URL, json=_pr_payload())
        httpx_mock.add_response(
            url=FILES_URL,
            json=[_file(f"src/f{i}.ts", patch="x" * 40) for i in range(5)],
        )
        pr = await GitHubService(settings).fetch_pr_info(
            "https://github.com/acme/widgets/pull/42"
        )
        total = sum(len(f.patch or "") for f in pr.files)
        # Budget plus at most one truncation marker.
        assert total < 50 + 80
        assert pr.truncated is True

    @pytest.mark.asyncio
    async def test_404_is_a_client_error(self, httpx_mock):
        httpx_mock.add_response(url=PR_URL, status_code=404, json={})
        with pytest.raises(GitHubError, match="not found"):
            await GitHubService(Settings()).fetch_pr_info(
                "https://github.com/acme/widgets/pull/42"
            )

    @pytest.mark.asyncio
    async def test_rate_limit_is_explained(self, httpx_mock):
        httpx_mock.add_response(
            url=PR_URL, status_code=403,
            headers={"x-ratelimit-remaining": "0"}, json={},
        )
        with pytest.raises(GitHubError, match="rate limit"):
            await GitHubService(Settings()).fetch_pr_info(
                "https://github.com/acme/widgets/pull/42"
            )


class TestUpstreamFailures:
    """
    Every one of these used to surface as a 500.

    A GitHub outage, a captive portal, or a payload shape change is not a bug
    in PRProof, and it must not be reported as one -- during a demo least of
    all. Each case has to arrive as a GitHubError, which the API turns into a
    400 with a sentence a person can act on.
    """

    URL = "https://github.com/acme/widgets/pull/42"

    @pytest.mark.asyncio
    async def test_network_failure_is_a_github_error(self, httpx_mock):
        httpx_mock.add_exception(httpx.ConnectError("connection refused"))
        with pytest.raises(GitHubError, match="Could not reach"):
            await GitHubService(Settings()).fetch_pr_info(self.URL)

    @pytest.mark.asyncio
    async def test_timeout_is_a_github_error(self, httpx_mock):
        httpx_mock.add_exception(httpx.ReadTimeout("too slow"))
        with pytest.raises(GitHubError, match="did not respond"):
            await GitHubService(Settings()).fetch_pr_info(self.URL)

    @pytest.mark.asyncio
    async def test_server_error_is_attributed_upstream(self, httpx_mock):
        httpx_mock.add_response(url=PR_URL, status_code=502, json={})
        with pytest.raises(GitHubError, match="upstream"):
            await GitHubService(Settings()).fetch_pr_info(self.URL)

    @pytest.mark.asyncio
    async def test_bad_credentials_are_explained(self, httpx_mock):
        httpx_mock.add_response(url=PR_URL, status_code=401, json={})
        with pytest.raises(GitHubError, match="GITHUB_TOKEN"):
            await GitHubService(Settings(github_token="bad")).fetch_pr_info(self.URL)

    @pytest.mark.asyncio
    async def test_a_body_that_is_not_json_is_a_github_error(self, httpx_mock):
        httpx_mock.add_response(url=PR_URL, status_code=200, content=b"<html>proxy</html>")
        with pytest.raises(GitHubError, match="not JSON"):
            await GitHubService(Settings()).fetch_pr_info(self.URL)

    @pytest.mark.asyncio
    async def test_a_payload_without_commit_shas_is_refused(self, httpx_mock):
        """
        The SHAs are what bind a review to a revision.

        Without them there is nothing honest to put in an evidence bundle, so
        the request fails rather than producing a fingerprint of "".
        """
        payload = _pr_payload()
        del payload["head"]["sha"]
        httpx_mock.add_response(url=PR_URL, json=payload)
        httpx_mock.add_response(url=FILES_URL, json=[_file()])
        with pytest.raises(GitHubError, match="could not read"):
            await GitHubService(Settings()).fetch_pr_info(self.URL)

    @pytest.mark.asyncio
    async def test_a_non_object_pull_request_payload_is_refused(self, httpx_mock):
        httpx_mock.add_response(url=PR_URL, json=["not", "a", "pull request"])
        with pytest.raises(GitHubError, match="unexpected pull request"):
            await GitHubService(Settings()).fetch_pr_info(self.URL)

    @pytest.mark.asyncio
    async def test_a_non_list_file_payload_is_refused(self, httpx_mock):
        httpx_mock.add_response(url=PR_URL, json=_pr_payload())
        httpx_mock.add_response(url=FILES_URL, json={"message": "unexpected"})
        with pytest.raises(GitHubError, match="unexpected file list"):
            await GitHubService(Settings()).fetch_pr_info(self.URL)

    @pytest.mark.asyncio
    async def test_a_file_entry_without_a_filename_is_refused(self, httpx_mock):
        httpx_mock.add_response(url=PR_URL, json=_pr_payload())
        httpx_mock.add_response(url=FILES_URL, json=[{"status": "modified", "patch": "@@"}])
        with pytest.raises(GitHubError, match="without a filename"):
            await GitHubService(Settings()).fetch_pr_info(self.URL)
