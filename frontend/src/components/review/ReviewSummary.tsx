import type { ReviewResponse } from "@/types";
import { Meter } from "@/components/ui/Meter";
import { cn } from "@/lib/utils";

const RISK_TONE: Record<string, "good" | "warn" | "bad"> = {
  LOW: "good",
  MEDIUM: "warn",
  HIGH: "bad",
  CRITICAL: "bad",
};

const TEXT: Record<"good" | "warn" | "bad" | "muted", string> = {
  good: "text-emerald-400",
  warn: "text-amber-400",
  bad: "text-orange-400",
  muted: "text-slate-400",
};

/**
 * The four numbers that answer "what happened here" before any scrolling.
 *
 * Risk is the highest of the two reviewers, matching what goes on chain --
 * never an average, because averaging a HIGH and a LOW produces a number
 * neither reviewer said.
 */
export function ReviewSummary({ review }: { review: ReviewResponse }) {
  const risk = review.evidence.final_risk;
  const riskScore = review.onchain.risk_score;
  const riskTone = RISK_TONE[risk] ?? "warn";

  const consensus = review.consensus;
  const findings = consensus
    ? consensus.shared_findings +
      consensus.reviewer_a_only +
      consensus.reviewer_b_only
    : review.review_a.findings.length;

  const scope = review.evidence.source.analysis_scope;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-800/60 border border-slate-800 rounded-xl overflow-hidden">
      <Tile
        label="Risk"
        value={risk}
        tone={riskTone}
        sub={`${riskScore} / 100 · highest of both reviewers`}
        meter={<Meter value={riskScore} tone={riskTone} label="Risk score" />}
      />

      <Tile
        label="Agreement"
        value={consensus ? `${(consensus.agreement_bps / 100).toFixed(1)}%` : "—"}
        tone={
          consensus
            ? consensus.verdict === "STRONG"
              ? "good"
              : consensus.verdict === "DISAGREEMENT"
                ? "bad"
                : "warn"
            : "muted"
        }
        sub={
          consensus
            ? consensus.verdict.replace(/_/g, " ").toLowerCase()
            : "single reviewer · no consensus computed"
        }
        meter={
          consensus ? (
            <Meter
              value={consensus.agreement_bps}
              max={10000}
              tone={
                consensus.verdict === "STRONG"
                  ? "good"
                  : consensus.verdict === "DISAGREEMENT"
                    ? "bad"
                    : "warn"
              }
              label="Agreement score"
            />
          ) : undefined
        }
      />

      <Tile
        label="Findings"
        value={findings}
        tone="muted"
        sub={
          consensus
            ? `${consensus.shared_findings} raised by both reviewers`
            : "reported by one reviewer"
        }
      />

      <Tile
        label="Files"
        value={scope.files_analyzed}
        tone={scope.truncated ? "warn" : "muted"}
        sub={
          scope.truncated
            ? `of ${scope.files_in_pr} changed · analysis truncated`
            : `of ${scope.files_in_pr} changed · complete`
        }
      />
    </div>
  );
}

function Tile({
  label,
  value,
  sub,
  tone,
  meter,
}: {
  label: string;
  value: React.ReactNode;
  sub: string;
  tone: "good" | "warn" | "bad" | "muted";
  meter?: React.ReactNode;
}) {
  return (
    <div className="bg-slate-900/40 px-4 py-3.5 min-w-0">
      <div className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
        {label}
      </div>
      <div
        className={cn(
          "text-2xl font-semibold tracking-tight tabular-nums mt-1",
          tone === "muted" ? "text-slate-100" : TEXT[tone]
        )}
      >
        {value}
      </div>
      {meter && <div className="mt-2">{meter}</div>}
      <div className="text-[11px] text-slate-500 mt-1.5 leading-snug">{sub}</div>
    </div>
  );
}
