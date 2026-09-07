/**
 * Re-deriving `source.diff_hash` from GitHub, in the browser.
 *
 * This closes the last link in the chain that otherwise asks for trust. The
 * bundle commits to a hash of the diff the models were shown, and the chain
 * commits to the bundle -- but nothing so far checks that the diff described
 * is the diff that is actually in the pull request. Until it is checked, the
 * evidence proves a review of *some* diff.
 *
 * Everything here runs against the public GitHub API from the reader's own
 * browser, with no token and no PRProof involvement, which is the whole point:
 * the check is worth nothing if it is performed by the party being checked.
 *
 * The normalization must match `backend/app/services/source_fingerprint.py`
 * exactly -- same endpoint, same fields, same ordering -- or a genuine bundle
 * would be reported as a mismatch.
 */
import { canonicalHash } from "./canonical";

const GITHUB_API = "https://api.github.com";

export class GitHubCheckError extends Error {}

/** Why a check could not be performed, as opposed to failing. */
export type DiffCheckOutcome =
  | { status: "MATCH"; diffHash: string; headSha: string; fileCount: number }
  | { status: "MISMATCH"; diffHash: string; expected: string; headSha: string; fileCount: number }
  | { status: "HEAD_MOVED"; currentHead: string; reviewedHead: string }
  | { status: "SCOPE_TRUNCATED"; analyzed: number; total: number }
  | { status: "UNAVAILABLE"; reason: string };

interface RawFile {
  filename?: unknown;
  status?: unknown;
  patch?: unknown;
}

async function get(path: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${GITHUB_API}${path}`, {
      headers: { Accept: "application/vnd.github+json" },
    });
  } catch {
    throw new GitHubCheckError(
      "Could not reach api.github.com from this browser."
    );
  }
  if (res.status === 404) {
    throw new GitHubCheckError(
      "GitHub returned 404. The repository may be private, in which case this " +
        "check can only be run by someone who can read it."
    );
  }
  if (res.status === 403 || res.status === 429) {
    throw new GitHubCheckError(
      "GitHub rate limit reached for this browser's IP address (60 requests " +
        "per hour without a token). Try again later."
    );
  }
  if (!res.ok) throw new GitHubCheckError(`GitHub API error ${res.status}.`);
  return res;
}

/**
 * The normalized diff, byte-identical to what the backend hashed.
 *
 * Sorted by filename; only the fields that affect what the model saw. A file
 * with no textual diff is carried as `patch: null` so its presence is still
 * committed to.
 */
export function normalizeDiff(files: RawFile[]) {
  return files
    .map((f) => ({
      filename: String(f.filename ?? ""),
      status: String(f.status ?? "modified"),
      patch: typeof f.patch === "string" ? f.patch : null,
    }))
    .sort((a, b) => (a.filename < b.filename ? -1 : a.filename > b.filename ? 1 : 0));
}

async function fetchAllFiles(
  owner: string,
  repo: string,
  number: number
): Promise<RawFile[]> {
  const collected: RawFile[] = [];
  // Ten pages of a hundred is well past any diff PRProof would have analyzed
  // whole; beyond it the bundle would have been marked truncated anyway.
  for (let page = 1; page <= 10; page++) {
    const res = await get(
      `/repos/${owner}/${repo}/pulls/${number}/files?per_page=100&page=${page}`
    );
    const batch = await res.json();
    if (!Array.isArray(batch)) {
      throw new GitHubCheckError("GitHub returned an unexpected file list.");
    }
    collected.push(...batch);
    if (batch.length < 100) break;
  }
  return collected;
}

/**
 * Recompute `diff_hash` for a bundle and say what it means.
 *
 * Two honest refusals are as important as the two verdicts:
 *
 *  - a pull request whose head has moved since the review cannot be
 *    reproduced from its current state, and that is not evidence of tampering;
 *  - a truncated analysis committed to a subset chosen by a server-side
 *    character budget, which a third party cannot reconstruct from the file
 *    list alone.
 *
 * Both are reported as what they are rather than folded into "mismatch".
 */
export async function checkDiffAgainstGitHub(source: {
  repository: string;
  pull_request: number;
  head_commit: string;
  diff_hash: string;
  analysis_scope?: { files_analyzed?: number; files_in_pr?: number; truncated?: boolean };
}): Promise<DiffCheckOutcome> {
  const scope = source.analysis_scope ?? {};
  if (scope.truncated) {
    return {
      status: "SCOPE_TRUNCATED",
      analyzed: Number(scope.files_analyzed ?? 0),
      total: Number(scope.files_in_pr ?? 0),
    };
  }

  const [owner, repo] = String(source.repository).split("/");
  if (!owner || !repo) {
    return { status: "UNAVAILABLE", reason: "The bundle's repository is not owner/repo." };
  }

  const pr = await (await get(`/repos/${owner}/${repo}/pulls/${source.pull_request}`)).json();
  const currentHead = String(pr?.head?.sha ?? "");
  if (currentHead !== source.head_commit) {
    return {
      status: "HEAD_MOVED",
      currentHead,
      reviewedHead: source.head_commit,
    };
  }

  const files = await fetchAllFiles(owner, repo, source.pull_request);
  const diffHash = await canonicalHash(normalizeDiff(files));

  return diffHash === source.diff_hash
    ? { status: "MATCH", diffHash, headSha: currentHead, fileCount: files.length }
    : {
        status: "MISMATCH",
        diffHash,
        expected: source.diff_hash,
        headSha: currentHead,
        fileCount: files.length,
      };
}
