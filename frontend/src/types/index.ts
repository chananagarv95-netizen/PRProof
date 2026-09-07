export interface PRFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  changes: number;
  patch: string | null;
  previous_filename: string | null;
}

export interface PRInfo {
  owner: string;
  repo: string;
  number: number;
  title: string;
  description: string | null;
  author: string;
  state: string;
  base_branch: string;
  head_branch: string;
  base_sha: string;
  head_sha: string;
  created_at: string;
  updated_at: string;
  commits: number;
  additions: number;
  deletions: number;
  changed_files: number;
  files: PRFile[];
  url: string;
  truncated: boolean;
  omitted_reason: string | null;
}

export type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO";
export type RiskLevel = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
export type Category =
  | "SECURITY" | "BUG" | "LOGIC" | "ERROR_HANDLING"
  | "PERFORMANCE" | "MAINTAINABILITY" | "TESTING" | "STYLE";

export interface Finding {
  severity: Severity;
  category: Category;
  file: string;
  line: number | null;
  title: string;
  description: string;
  recommendation: string;
}

export interface ReviewResult {
  summary: string;
  risk_level: RiskLevel;
  risk_score: number;
  findings: Finding[];
  test_assessment: { status: string; reason: string };
  files_analyzed: number;
  model_used: string;
  provider: string;
  role: string;
}

export type ConsensusVerdict =
  | "STRONG" | "PARTIAL" | "DISAGREEMENT" | "SINGLE_REVIEWER";

export interface Consensus {
  risk_agreement: boolean;
  risk_a: RiskLevel;
  risk_b: RiskLevel;
  risk_distance: number;
  risk_score_a: number;
  risk_score_b: number;
  shared_findings: number;
  reviewer_a_only: number;
  reviewer_b_only: number;
  severity_agreements: number;
  agreement_bps: number;
  verdict: ConsensusVerdict;
  method: string;
}

export interface ConsensusDetail {
  shared: {
    similarity_bps: number;
    severity_agreement: boolean;
    a: Finding;
    b: Finding;
  }[];
  reviewer_a_only: Finding[];
  reviewer_b_only: Finding[];
}

export interface EvidenceBundle {
  schema_version: string;
  created_at: string;
  source: {
    provider: string;
    repository: string;
    pull_request: number;
    base_commit: string;
    head_commit: string;
    diff_hash: string;
    source_hash: string;
    analysis_scope: {
      files_in_pr: number;
      files_analyzed: number;
      truncated: boolean;
      omitted_reason: string | null;
    };
  };
  reviews: {
    role: string;
    provider: string;
    model: string;
    risk_level: RiskLevel;
    risk_score: number;
    findings_count: number;
    review_hash: string;
  }[];
  consensus: Record<string, unknown>;
  final_risk: RiskLevel;
}

/**
 * The exact `submitAttestation` argument set, derived server-side from the
 * bundle that was hashed. The browser passes these through unmodified.
 */
export interface OnchainArgs {
  attestation_id: string;
  repository_hash: string;
  pull_request_hash: string;
  source_commit_hash: string;
  evidence_hash: string;
  risk_score: number;
  reviewer_count: number;
  /** PRProofRegistry.Consensus: 0 SINGLE, 1 STRONG, 2 PARTIAL, 3 DISAGREEMENT */
  consensus: number;
  agreement_bps: number;
  /** Schema version packed as major*100 + minor. */
  evidence_version: number;
  schema_version: string;
  chain_id: number;
  contract_address: string;
}

/** An attestation as the contract returns it. */
export interface OnchainAttestation {
  reviewer: `0x${string}`;
  repositoryHash: `0x${string}`;
  pullRequestHash: `0x${string}`;
  sourceCommitHash: `0x${string}`;
  evidenceHash: `0x${string}`;
  riskScore: number;
  reviewerCount: number;
  consensus: number;
  agreementBps: number;
  evidenceVersion: number;
  timestamp: bigint;
  exists: boolean;
}

export interface ReviewResponse {
  review_id: string;
  created_at: string;
  pr_info: PRInfo;
  review_a: ReviewResult;
  review_b: ReviewResult | null;
  consensus: Consensus | null;
  consensus_detail: ConsensusDetail | null;
  evidence: EvidenceBundle;
  evidence_canonical_json: string;
  evidence_hash: string;
  onchain: OnchainArgs;
  notes: string[];
}

export interface VerifyResponse {
  review_id: string | null;
  computed_hash: string;
  stored_hash: string | null;
  matches_stored: boolean | null;
  onchain_checked: boolean;
  onchain_hash: string | null;
  matches_onchain: boolean | null;
  verdict: string;
  detail: string;
}

export interface ReviewListItem {
  review_id: string;
  repository: string;
  pull_request: number;
  evidence_hash: string;
  final_risk: RiskLevel;
  created_at: string;
  consensus_verdict: string | null;
  agreement_bps: number | null;
  anchor: {
    transaction_hash: string;
    chain_id: number;
    contract_address: string;
    wallet_address: string;
  } | null;
}

export interface HealthResponse {
  status: string;
  evidence_schema_version: string;
  capabilities: {
    ai_providers_configured: string[];
    second_review_available: boolean;
    independent_provider_available: boolean;
    github_token_configured: boolean;
    contract_address_configured: boolean;
    chain_id: number;
  };
}
