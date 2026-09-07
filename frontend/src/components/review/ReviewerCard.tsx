import type { ReviewResult } from "@/types";
import { RiskBadge } from "./RiskBadge";
import { Meter } from "@/components/ui/Meter";
import { cn } from "@/lib/utils";
import { Bot, FlaskConical } from "lucide-react";

const RISK_TONE: Record<string, "good" | "warn" | "bad"> = {
  LOW: "good",
  MEDIUM: "warn",
  HIGH: "bad",
  CRITICAL: "bad",
};

/**
 * One reviewer's independent verdict.
 *
 * Provider and model are always shown. When reviewer B ran on the same model
 * as reviewer A the independence is prompt-level only, and the reader needs to
 * be able to see that for themselves rather than take the word "independent".
 */
export function ReviewerCard({
  review,
  title,
  role,
}: {
  review: ReviewResult;
  title: string;
  role?: string;
}) {
  const tone = RISK_TONE[review.risk_level] ?? "warn";

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/40 overflow-hidden flex flex-col">
      <header className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-slate-800/80 border border-slate-700 flex items-center justify-center shrink-0">
            <Bot className="w-3.5 h-3.5 text-sky-400" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-100 tracking-tight truncate">
              {title}
            </h3>
            <p className="text-[11px] text-slate-500 font-mono truncate">
              {review.provider} · {review.model_used}
            </p>
          </div>
        </div>
        <RiskBadge level={review.risk_level} />
      </header>

      <div className="px-5 py-4 border-b border-slate-800/60">
        <div className="flex items-end justify-between gap-4 mb-2">
          <div className="flex items-baseline gap-1.5">
            <span
              className={cn(
                "text-3xl font-semibold tabular-nums tracking-tight",
                tone === "good" && "text-emerald-400",
                tone === "warn" && "text-amber-400",
                tone === "bad" && "text-orange-400"
              )}
            >
              {review.risk_score}
            </span>
            <span className="text-sm text-slate-600">/100</span>
          </div>
          <div className="flex gap-5 text-right">
            <div>
              <div className="text-lg font-semibold text-slate-100 tabular-nums leading-tight">
                {review.findings.length}
              </div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                Findings
              </div>
            </div>
            <div>
              <div className="text-lg font-semibold text-slate-100 tabular-nums leading-tight">
                {review.files_analyzed}
              </div>
              <div className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                Files
              </div>
            </div>
          </div>
        </div>
        <Meter
          value={review.risk_score}
          tone={tone}
          label={`${title} risk score`}
        />
      </div>

      <p className="px-5 py-4 text-[13px] text-slate-300 leading-relaxed whitespace-pre-wrap flex-1">
        {review.summary}
      </p>

      <div className="px-5 py-3 border-t border-slate-800/60 bg-slate-950/40 flex items-start gap-2 text-[11px] text-slate-500">
        <FlaskConical className="w-3.5 h-3.5 shrink-0 mt-px" />
        <span className="leading-relaxed">
          Tests {review.test_assessment.status.replace(/_/g, " ").toLowerCase()} —{" "}
          {review.test_assessment.reason}
        </span>
      </div>
      {role && <span className="sr-only">{role}</span>}
    </section>
  );
}
