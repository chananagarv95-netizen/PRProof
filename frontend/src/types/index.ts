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
  created_at: string;
  updated_at: string;
  commits: number;
  additions: number;
  deletions: number;
  changed_files: number;
  files: PRFile[];
  url: string;
}

export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export type Category =
  | 'SECURITY'
  | 'BUG'
  | 'LOGIC'
  | 'ERROR_HANDLING'
  | 'PERFORMANCE'
  | 'MAINTAINABILITY'
  | 'TESTING'
  | 'STYLE';

export type RiskLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface Finding {
  severity: Severity;
  category: Category;
  file: string;
  line: number | null;
  title: string;
  description: string;
  recommendation: string;
}

export interface TestAssessment {
  status: string; // NOT_EXECUTED, PASS, FAIL, UNKNOWN
  reason: string;
}

export interface ReviewResult {
  summary: string;
  risk_level: RiskLevel;
  risk_score: number;
  findings: Finding[];
  test_assessment: TestAssessment;
  files_analyzed: number;
  model_used: string;
  provider: string;
}

export interface ReviewResponse {
  review: ReviewResult;
  pr_info: PRInfo;
  review_hash: string;
  review_id: string;
  created_at: string;
  canonical_json: string;
}

export interface VerifyResponse {
  verified: boolean;
  expected_hash: string;
  computed_hash: string;
  review_id: string;
}
