/**
 * The commitments that go on chain, derived from an evidence bundle alone.
 *
 * A line-for-line mirror of backend/app/services/commitments.py. It exists so
 * that a browser holding nothing but an evidence bundle JSON file can compute
 * every value an attestation stores and check them itself -- without asking
 * the PRProof API for anything, and therefore without trusting it.
 *
 * backend/tests/fixtures/commitment_vectors.json pins this file to the Python
 * implementation, and `npm run check:commitments` fails the build on a
 * divergence. That matters more here than almost anywhere else: if the two
 * disagreed, this browser would derive commitments no attestation matches and
 * report perfectly genuine evidence as unanchored.
 */
// Relative rather than aliased: scripts/check-commitments.mjs compiles this
// file standalone, with no bundler in the loop, to run it against the backend
// fixture.
import { canonicalHash, toBytes32 } from "./canonical";

/**
 * Contract enum PRProofRegistry.Consensus. The numeric ordering is part of the
 * ABI, so it is pinned here and mirrored in
 * backend/app/services/commitments.py.
 */
export const CONSENSUS_ENUM = {
  SINGLE_REVIEWER: 0,
  STRONG: 1,
  PARTIAL: 2,
  DISAGREEMENT: 3,
} as const;

export const CONSENSUS_LABEL: Record<number, string> = {
  0: "SINGLE_REVIEWER",
  1: "STRONG",
  2: "PARTIAL",
  3: "DISAGREEMENT",
};

export class CommitmentError extends Error {}

/** The subset of an evidence bundle that commitments are derived from. */
export interface CommitmentSource {
  schema_version?: unknown;
  source?: {
    repository?: unknown;
    pull_request?: unknown;
    base_commit?: unknown;
    head_commit?: unknown;
  };
  reviews?: { risk_score?: unknown }[];
  consensus?: { verdict?: unknown; agreement_bps?: unknown } | null;
}

/** Everything an attestation commits to that a verifier can recompute. */
export interface DerivedCommitments {
  repository_hash: `0x${string}`;
  pull_request_hash: `0x${string}`;
  source_commit_hash: `0x${string}`;
  evidence_hash: `0x${string}`;
  risk_score: number;
  reviewer_count: number;
  consensus: number;
  agreement_bps: number;
  evidence_version: number;
}

export const repositoryCommitment = (repository: string) =>
  canonicalHash({ repository });

export const pullRequestCommitment = (repository: string, pullRequest: number) =>
  canonicalHash({ repository, pull_request: pullRequest });

export const sourceCommitCommitment = (baseCommit: string, headCommit: string) =>
  canonicalHash({ base: baseCommit, head: headCommit });

/**
 * The id an attestation is filed under.
 *
 * Derived from the review id, not from the bundle, so the same evidence can be
 * anchored more than once without colliding. A verifier who does not hold the
 * review id looks the attestation up by evidence hash instead -- which is the
 * whole reason `getAttestationsByEvidence` exists on the contract.
 */
export const attestationIdFor = (reviewId: string) =>
  canonicalHash({ review_id: reviewId });

/** Pack "major.minor" into the uint16 the contract stores ("1.0" -> 100). */
export function packEvidenceVersion(schemaVersion: string): number {
  const parts = String(schemaVersion).split(".");
  // Digits only, mirroring Python's int(): Number() would accept "" (as 0),
  // " 2 " and "0x10", so "1." would pack here and raise there -- and a version
  // that packs differently on the two sides is a commitment mismatch.
  const parse = (text: string): number => {
    if (!/^[+-]?[0-9]+$/.test(text)) {
      throw new CommitmentError(`unparsable schema version "${schemaVersion}"`);
    }
    return Number(text);
  };
  const major = parse(parts[0]);
  const minor = parts.length > 1 ? parse(parts[1]) : 0;
  if (!Number.isInteger(major) || !Number.isInteger(minor)) {
    throw new CommitmentError(`unparsable schema version "${schemaVersion}"`);
  }
  const packed = major * 100 + minor;
  if (packed < 0 || packed > 65535) {
    throw new CommitmentError(
      `schema version ${schemaVersion} does not fit in uint16`
    );
  }
  return packed;
}

/** Highest risk score across reviewers, matching final_risk's conservatism. */
export function headlineRiskScore(bundle: CommitmentSource): number {
  const scores = (bundle.reviews ?? []).map((r) => Number(r?.risk_score ?? 0));
  return scores.length ? Math.max(...scores) : 0;
}

/**
 * The contract's Consensus enum for this bundle.
 *
 * An unrecognised verdict falls back to SINGLE rather than to a stronger
 * claim, exactly as the backend does: a future verdict string must never be
 * read as STRONG by one side and SINGLE by the other.
 */
export function consensusCode(bundle: CommitmentSource): number {
  const verdict = String(bundle.consensus?.verdict ?? "SINGLE_REVIEWER");
  return (CONSENSUS_ENUM as Record<string, number>)[verdict] ?? 0;
}

export function agreementBps(bundle: CommitmentSource): number {
  return Number(bundle.consensus?.agreement_bps ?? 0);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== "string") {
    throw new CommitmentError(`evidence bundle is missing '${field}'`);
  }
  return value;
}

/**
 * Recompute every bundle-derivable commitment.
 *
 * Deliberately excludes the attestation id, which is not a function of the
 * bundle -- callers checking an attestation use only what they can derive.
 */
export async function deriveFromBundle(
  bundle: CommitmentSource,
  evidenceHash: string
): Promise<DerivedCommitments> {
  const source = bundle?.source;
  if (!source || typeof source !== "object") {
    throw new CommitmentError("evidence bundle is missing 'source'");
  }
  const repository = requireString(source.repository, "source.repository");
  const baseCommit = requireString(source.base_commit, "source.base_commit");
  const headCommit = requireString(source.head_commit, "source.head_commit");
  const pullRequest = Number(source.pull_request);
  if (!Number.isInteger(pullRequest)) {
    throw new CommitmentError("evidence bundle is missing 'source.pull_request'");
  }
  const schemaVersion = requireString(bundle.schema_version, "schema_version");

  return {
    repository_hash: toBytes32(await repositoryCommitment(repository)),
    pull_request_hash: toBytes32(
      await pullRequestCommitment(repository, pullRequest)
    ),
    source_commit_hash: toBytes32(
      await sourceCommitCommitment(baseCommit, headCommit)
    ),
    evidence_hash: toBytes32(evidenceHash),
    risk_score: headlineRiskScore(bundle),
    reviewer_count: (bundle.reviews ?? []).length,
    consensus: consensusCode(bundle),
    agreement_bps: agreementBps(bundle),
    evidence_version: packEvidenceVersion(schemaVersion),
  };
}
