import type { Consensus, ConsensusDetail } from "@/types";
import { Panel, Caveat } from "@/components/ui/Panel";
import { SegmentBar } from "@/components/ui/Meter";
import { StatusPill, type Tone } from "@/components/ui/Status";
import { cn } from "@/lib/utils";

const VERDICT: Record<
  string,
  { label: string; tone: Tone; ring: string; blurb: string }
> = {
  STRONG: {
    label: "Strong agreement",
    tone: "good",
    ring: "text-emerald-400",
    blurb:
      "Both reviewers reached the same risk level and matched on most of what they found.",
  },
  PARTIAL: {
    label: "Partial agreement",
    tone: "warn",
    ring: "text-amber-400",
    blurb:
      "The reviewers overlap but do not fully agree. The differences below are where a human should look first.",
  },
  DISAGREEMENT: {
    label: "Disagreement",
    tone: "bad",
    ring: "text-red-400",
    blurb:
      "The reviewers reached materially different conclusions. Treat this pull request as unresolved, not as reviewed.",
  },
  SINGLE_REVIEWER: {
    label: "Single reviewer",
    tone: "idle",
    ring: "text-slate-400",
    blurb: "Only one reviewer ran, so no consensus was computed.",
  },
};

function pct(bps: number) {
  // Basis points are integers all the way through so the value is hashable;
  // one decimal place is the most precision that number actually carries.
  return (bps / 100).toFixed(1);
}

/**
 * Where two independent reviews agree, and where they do not.
 *
 * This is the product's core claim, so it is given the largest number on the
 * page. The score is an analytical measure of overlap between two model
 * outputs -- not a probability, not a confidence -- and that is stated where
 * the number is, not in a footnote somewhere else.
 */
export function ConsensusPanel({
  consensus,
  detail,
}: {
  consensus: Consensus;
  detail: ConsensusDetail | null;
}) {
  const copy = VERDICT[consensus.verdict] ?? VERDICT.SINGLE_REVIEWER;
  const shared = consensus.shared_findings;
  const aOnly = consensus.reviewer_a_only;
  const bOnly = consensus.reviewer_b_only;

  return (
    <Panel
      title="Consensus"
      subtitle={`Deterministic comparison · method ${consensus.method}`}
      right={<StatusPill tone={copy.tone} label={copy.label} />}
      flush
    >
      <div className="grid lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div className="px-5 py-5 border-b lg:border-b-0 lg:border-r border-slate-800/70">
          <div className="flex items-baseline gap-2">
            <span
              className={cn(
                "text-5xl font-semibold tabular-nums tracking-tighter",
                copy.ring
              )}
            >
              {pct(consensus.agreement_bps)}
            </span>
            <span className={cn("text-2xl font-semibold", copy.ring)}>%</span>
          </div>
          <div className="text-[11px] uppercase tracking-[0.14em] text-slate-500 mt-1">
            Agreement · analytical heuristic
          </div>

          <div className="mt-4 space-y-2">
            <SegmentBar
              segments={[
                { value: shared, tone: "accent", label: "Shared" },
                { value: aOnly, tone: "muted", label: "Reviewer A only" },
                { value: bOnly, tone: "muted", label: "Reviewer B only" },
              ]}
            />
            <div className="grid grid-cols-3 gap-2 pt-1">
              <Count value={shared} label="Shared" tone="accent" />
              <Count value={aOnly} label="A only" />
              <Count value={bOnly} label="B only" />
            </div>
          </div>

          <p className="text-[13px] text-slate-400 leading-relaxed mt-4">
            {copy.blurb}
          </p>
        </div>

        <div className="px-5 py-5 min-w-0">
          <div className="grid sm:grid-cols-3 gap-2 mb-5">
            <RiskCell label="Reviewer A" level={consensus.risk_a} score={consensus.risk_score_a} />
            <RiskCell label="Reviewer B" level={consensus.risk_b} score={consensus.risk_score_b} />
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/50 px-3 py-2.5">
              <div className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                Same risk level
              </div>
              <div
                className={cn(
                  "text-sm font-medium mt-1",
                  consensus.risk_agreement ? "text-emerald-400" : "text-amber-400"
                )}
              >
                {consensus.risk_agreement
                  ? "Yes"
                  : `No · ${consensus.risk_distance} level${consensus.risk_distance === 1 ? "" : "s"} apart`}
              </div>
            </div>
          </div>

          {detail && detail.shared.length > 0 ? (
            <div>
              <h3 className="text-[10px] uppercase tracking-[0.14em] text-slate-500 mb-2">
                Findings both reviewers raised
              </h3>
              <ul className="space-y-1.5">
                {detail.shared.map((pair, i) => (
                  <li
                    key={i}
                    className="rounded-lg border border-slate-800/80 bg-slate-950/50 px-3 py-2.5 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-[13px] text-slate-200 leading-snug">
                        {pair.a.title}
                      </span>
                      <span className="text-[11px] text-sky-400/80 shrink-0 tabular-nums font-mono">
                        {pct(pair.similarity_bps)}%
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      <span className="text-slate-600">B:</span> {pair.b.title}
                      {" · "}
                      {pair.severity_agreement ? (
                        <span className="text-emerald-400">severity agreed</span>
                      ) : (
                        <span className="text-amber-400">
                          severity differs ({pair.a.severity} vs {pair.b.severity})
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-[13px] text-slate-500 leading-relaxed">
              The reviewers did not raise any of the same findings. Every issue
              below was reported by exactly one of them, which is itself the
              signal: nothing here was independently corroborated.
            </p>
          )}
        </div>
      </div>

      <div className="px-5 py-4 border-t border-slate-800/70 bg-slate-950/30">
        <Caveat>
          The agreement score is an analytical measure of how much two model
          outputs overlap. It is not a probability, not a confidence, and not a
          measure of whether either reviewer is correct. Its purpose is to make
          disagreement visible.
        </Caveat>
      </div>
    </Panel>
  );
}

function Count({
  value,
  label,
  tone,
}: {
  value: number;
  label: string;
  tone?: "accent";
}) {
  return (
    <div className="min-w-0">
      <div
        className={cn(
          "text-lg font-semibold tabular-nums leading-tight",
          tone === "accent" ? "text-sky-400" : "text-slate-300"
        )}
      >
        {value}
      </div>
      <div className="text-[10px] uppercase tracking-[0.12em] text-slate-500 truncate">
        {label}
      </div>
    </div>
  );
}

function RiskCell({
  label,
  level,
  score,
}: {
  label: string;
  level: string;
  score: number;
}) {
  return (
    <div className="rounded-lg border border-slate-800/80 bg-slate-950/50 px-3 py-2.5 min-w-0">
      <div className="text-[10px] uppercase tracking-[0.12em] text-slate-500 truncate">
        {label}
      </div>
      <div className="text-sm font-medium text-slate-200 mt-1 tabular-nums">
        {level} <span className="text-slate-600">·</span> {score}
      </div>
    </div>
  );
}
