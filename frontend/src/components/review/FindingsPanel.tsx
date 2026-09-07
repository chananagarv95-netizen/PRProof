"use client";

import { useMemo, useState } from "react";
import type { ConsensusDetail, Finding, ReviewResult, Severity } from "@/types";
import { RiskBadge } from "./RiskBadge";
import { Panel } from "@/components/ui/Panel";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/lib/utils";
import { ChevronRight, ShieldCheck, Users, Wrench } from "lucide-react";

const SEVERITY_ORDER: Record<string, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
  INFO: 4,
};

const SEVERITIES: Severity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"];

type Group = {
  key: string;
  label: string;
  hint: string;
  findings: Finding[];
  accent?: boolean;
};

/**
 * Findings, grouped two ways.
 *
 * By agreement is the default because it is the signal this product exists to
 * surface: a finding both reviewers raised independently carries different
 * weight from one only a single model saw, and a flat merged list erases
 * exactly that. By severity is offered alongside it, because that is how
 * someone triaging a change actually reads a findings list.
 */
export function FindingsPanel({
  reviewA,
  reviewB,
  detail,
}: {
  reviewA: ReviewResult;
  reviewB: ReviewResult | null;
  detail: ConsensusDetail | null;
}) {
  const [mode, setMode] = useState<"agreement" | "severity">("agreement");

  const all = useMemo(() => {
    // Deduplicated the same way the consensus engine does: a matched pair is
    // one finding, represented by reviewer A's wording.
    if (detail) {
      return [
        ...detail.shared.map((p) => p.a),
        ...detail.reviewer_a_only,
        ...detail.reviewer_b_only,
      ];
    }
    // No comparison was computed. Both lists are shown as they came, because
    // merging them here would invent a matching the consensus engine never
    // performed.
    return [...reviewA.findings, ...(reviewB?.findings ?? [])];
  }, [detail, reviewA.findings, reviewB]);

  const bySeverity = useMemo<Group[]>(
    () =>
      SEVERITIES.map((severity) => ({
        key: severity as string,
        label: severity as string,
        hint: "",
        findings: all.filter((f) => f.severity === severity),
      })).filter((g) => g.findings.length > 0),
    [all]
  );

  const byAgreement: Group[] = detail
    ? [
        {
          key: "shared",
          label: `Raised by both reviewers · ${detail.shared.length}`,
          hint: "Independently identified twice.",
          findings: detail.shared.map((p) => p.a),
          accent: true,
        },
        {
          key: "a",
          label: `Reviewer A only · ${detail.reviewer_a_only.length}`,
          hint: "Reviewer B did not report this.",
          findings: detail.reviewer_a_only,
        },
        {
          key: "b",
          label: `Reviewer B only · ${detail.reviewer_b_only.length}`,
          hint: "Reviewer A did not report this.",
          findings: detail.reviewer_b_only,
        },
      ].filter((g) => g.findings.length > 0)
    : [
        {
          key: "a",
          label: `Reviewer A · ${reviewA.findings.length}`,
          hint: reviewB
            ? "No comparison was computed for these two reviews."
            : "One reviewer only; nothing corroborated them.",
          findings: reviewA.findings,
        },
        ...(reviewB
          ? [
              {
                key: "b",
                label: `Reviewer B · ${reviewB.findings.length}`,
                hint: "No comparison was computed for these two reviews.",
                findings: reviewB.findings,
              },
            ]
          : []),
      ].filter((g) => g.findings.length > 0);

  const groups = mode === "agreement" ? byAgreement : bySeverity;
  const total = all.length;
  const counts = SEVERITIES.map((s) => ({
    severity: s,
    count: all.filter((f) => f.severity === s).length,
  })).filter((c) => c.count > 0);

  return (
    <Panel
      title="Findings"
      subtitle={
        detail
          ? "Matched pairs are counted once, using reviewer A's wording"
          : "Single reviewer"
      }
      right={
        total > 0 && detail ? (
          <div className="flex items-center gap-0.5 rounded-lg border border-slate-800 bg-slate-950/60 p-0.5">
            <Toggle
              active={mode === "agreement"}
              onClick={() => setMode("agreement")}
              icon={<Users className="w-3 h-3" />}
              label="By agreement"
            />
            <Toggle
              active={mode === "severity"}
              onClick={() => setMode("severity")}
              icon={<Wrench className="w-3 h-3" />}
              label="By severity"
            />
          </div>
        ) : null
      }
    >
      {total === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="w-5 h-5" />}
          title="No findings were reported"
          detail="That is the reviewers' opinion of this diff, not a guarantee that the code is free of defects."
          compact
        />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {counts.map(({ severity, count }) => (
              <span
                key={severity}
                className="inline-flex items-center gap-1.5 text-[11px] text-slate-400"
              >
                <RiskBadge level={severity} size="sm" />
                <span className="tabular-nums text-slate-500">{count}</span>
              </span>
            ))}
          </div>

          {groups.map((g) => (
            <div key={g.key}>
              <div className="flex items-baseline gap-2 mb-2">
                <h3
                  className={cn(
                    "text-[11px] uppercase tracking-[0.14em]",
                    g.accent ? "text-sky-400" : "text-slate-400"
                  )}
                >
                  {mode === "severity" ? `${g.label} · ${g.findings.length}` : g.label}
                </h3>
                {g.hint && (
                  <span className="text-[11px] text-slate-600">{g.hint}</span>
                )}
              </div>
              <ul className="space-y-1.5">
                {[...g.findings]
                  .sort(
                    (a, b) =>
                      (SEVERITY_ORDER[a.severity] ?? 9) -
                      (SEVERITY_ORDER[b.severity] ?? 9)
                  )
                  .map((f, i) => (
                    <FindingRow key={`${g.key}-${i}-${f.title}`} finding={f} />
                  ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function Toggle({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] transition-colors",
        active
          ? "bg-slate-800 text-slate-100"
          : "text-slate-500 hover:text-slate-300"
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function FindingRow({ finding }: { finding: Finding }) {
  const [open, setOpen] = useState(false);
  const severe = finding.severity === "CRITICAL" || finding.severity === "HIGH";

  return (
    <li
      className={cn(
        "border rounded-lg bg-slate-950/50 overflow-hidden transition-colors",
        severe ? "border-orange-500/25" : "border-slate-800/80"
      )}
    >
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-start gap-3 px-3.5 py-3 text-left hover:bg-slate-900/60 transition-colors"
        aria-expanded={open}
      >
        <ChevronRight
          className={cn(
            "w-3.5 h-3.5 text-slate-600 shrink-0 mt-1 transition-transform",
            open && "rotate-90"
          )}
        />
        <RiskBadge level={finding.severity} size="sm" />
        <span className="flex-1 min-w-0">
          <span className="block text-[13px] text-slate-100 leading-snug">
            {finding.title}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[11px] min-w-0">
            <span className="font-mono text-slate-500 truncate max-w-full">
              {finding.file}
              {finding.line !== null && (
                <span className="text-sky-400/70">:{finding.line}</span>
              )}
            </span>
            <span className="text-slate-700">·</span>
            <span className="text-slate-500 uppercase tracking-[0.1em] text-[10px]">
              {finding.category.replace(/_/g, " ")}
            </span>
          </span>
        </span>
      </button>

      {open && (
        <div className="px-3.5 pb-3.5 pt-0.5 space-y-3 border-t border-slate-800/70">
          <Block label="What the reviewer said" body={finding.description} />
          <Block label="Recommendation" body={finding.recommendation} accent />
        </div>
      )}
    </li>
  );
}

function Block({
  label,
  body,
  accent,
}: {
  label: string;
  body: string;
  accent?: boolean;
}) {
  return (
    <div className="pt-3">
      <div
        className={cn(
          "text-[10px] uppercase tracking-[0.14em] mb-1.5",
          accent ? "text-sky-400/80" : "text-slate-500"
        )}
      >
        {label}
      </div>
      <p className="text-[13px] text-slate-300 leading-relaxed whitespace-pre-wrap">
        {body}
      </p>
    </div>
  );
}
