import { PRInfo, ReviewResponse, VerifyResponse } from '@/types';

const API_BASE = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8000';

export async function fetchPR(url: string): Promise<PRInfo> {
  const res = await fetch(`${API_BASE}/api/github/pr`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || 'Failed to fetch PR info');
  }
  return res.json();
}

export async function submitReview(prUrl: string): Promise<ReviewResponse> {
  const res = await fetch(`${API_BASE}/api/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pr_url: prUrl }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || 'Failed to run review');
  }
  return res.json();
}

export async function getReview(reviewId: string): Promise<ReviewResponse> {
  const res = await fetch(`${API_BASE}/api/reviews/${reviewId}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || 'Review not found');
  }
  return res.json();
}

export async function verifyReview(reviewId: string, canonicalJson: string): Promise<VerifyResponse> {
  const res = await fetch(`${API_BASE}/api/reviews/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ review_id: reviewId, canonical_json: canonicalJson }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || 'Failed to verify review');
  }
  return res.json();
}
