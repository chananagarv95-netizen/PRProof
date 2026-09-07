import type {
  HealthResponse,
  PRInfo,
  ReviewListItem,
  ReviewResponse,
  VerifyResponse,
} from "@/types";

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  // Content-Type is set only when there is a body. Sending it on a GET makes
  // the request non-simple, so the browser issues a CORS preflight before
  // every read -- doubling the round trips and failing outright against a
  // backend whose allowed origins do not happen to list this one.
  const headers: Record<string, string> = { ...(init?.headers as Record<string, string>) };
  if (init?.body !== undefined && headers["Content-Type"] === undefined) {
    headers["Content-Type"] = "application/json";
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch {
    throw new Error(
      `Cannot reach the PRProof API at ${API_BASE}. Is the backend running, ` +
        `and does its CORS_ORIGINS list this page's origin?`
    );
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    // FastAPI reports validation failures as a list of objects; rendering one
    // straight into the UI produces "[object Object]".
    const detail =
      typeof body?.detail === "string"
        ? body.detail
        : Array.isArray(body?.detail)
          ? body.detail.map((d: { msg?: string }) => d?.msg).filter(Boolean).join("; ")
          : null;
    throw new Error(detail || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const getHealth = () => request<HealthResponse>("/api/health");

export const fetchPR = (url: string) =>
  request<PRInfo>("/api/github/pr", {
    method: "POST",
    body: JSON.stringify({ url }),
  });

export const createReview = (prUrl: string) =>
  request<ReviewResponse>("/api/reviews", {
    method: "POST",
    body: JSON.stringify({ pr_url: prUrl }),
  });

export const getReview = (reviewId: string) =>
  request<ReviewResponse>(`/api/reviews/${reviewId}`);

export const listReviews = (limit = 50) =>
  request<ReviewListItem[]>(`/api/reviews?limit=${limit}`);

export const verifyEvidence = (payload: {
  review_id?: string;
  evidence?: unknown;
  evidence_canonical_json?: string;
}) =>
  request<VerifyResponse>("/api/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const recordAnchor = (
  reviewId: string,
  payload: {
    transaction_hash: string;
    chain_id: number;
    contract_address: string;
    wallet_address: string;
  }
) =>
  request<{ recorded: boolean }>(`/api/reviews/${reviewId}/anchor`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
