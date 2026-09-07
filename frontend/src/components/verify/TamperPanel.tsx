"use client";

import { useMemo } from "react";
import { Panel } from "@/components/ui/Panel";
import { cn } from "@/lib/utils";
import {
  affectedCommitments,
  diffDocuments,
  formatValue,
  type Change,
} from "@/lib/evidenceDiff";
import { FlaskConical, RotateCcw } from "lucide-react";

/**
 * The tamper test.
 *
 * The claim this product makes is that an evidence artifact cannot be quietly
 * edited after it has been anchored. A claim like that is worth exactly as much
 * as the demonstration of it, so this makes the demonstration a button rather
 * than an instruction to hand-edit JSON.
 *
 * Everything here is local and deterministic: each edit rewrites one named
 * field in the document already in the textarea. Nothing is sent anywhere, no
 * transaction is submitted, and the verification result that follows is the
 * ordinary one computed by the page -- not a special "demo" path.
 */

type Edit = {
  id: string;
  label: string;
  description: string;
  /** Returns the mutated document, or null when the field is not present. */
  apply: (bundle: Record<string, unknown>) => Record<string, unknown> | null;
};

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

const EDITS: Edit[] = [
  {
    id: "risk",
    label: "Downgrade the headline risk",
    description: "final_risk: HIGH → LOW",
    apply: (bundle) => {
      if (typeof bundle.final_risk !== "string") return null;
      const next = clone(bundle);
      next.final_risk = next.final_risk === "LOW" ? "MEDIUM" : "LOW";
      return next;
    },
  },
  {
    id: "score",
    label: "Lower a reviewer's score",
    description: "reviews[0].risk_score → 5",
    apply: (bundle) => {
      const reviews = bundle.reviews;
      if (!Array.isArray(reviews) || reviews.length === 0) return null;
      const next = clone(bundle);
      (next.reviews as Record<string, unknown>[])[0].risk_score = 5;
      return next;
    },
  },
  {
    id: "consensus",
    label: "Claim the reviewers agreed",
    description: "consensus.verdict → STRONG",
    apply: (bundle) => {
      if (!bundle.consensus || typeof bundle.consensus !== "object") return null;
      const next = clone(bundle);
      (next.consensus as Record<string, unknown>).verdict = "STRONG";
      return next;
    },
  },
  {
    id: "commit",
    label: "Point at a different commit",
    description: "source.head_commit → 0000…",
    apply: (bundle) => {
      const source = bundle.source as Record<string, unknown> | undefined;
      if (!source || typeof source.head_commit !== "string") return null;
      const next = clone(bundle);
      (next.source as Record<string, unknown>).head_commit = "0".repeat(40);
      return next;
    },
  },
];

export function TamperPanel({
  currentText,
  originalDocument,
  onChangeText,
  disabled,
}: {
  currentText: string;
  /** The bundle as the API issued it, used both to diff and to restore. */
  originalDocument: unknown;
  onChangeText: (text: string) => void;
  disabled?: boolean;
}) {
  const parsed = useMemo(() => {
    try {
      const value = JSON.parse(currentText);
      return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }, [currentText]);

  const changes: Change[] = useMemo(() => {
    if (!originalDocument || !parsed) return [];
    return diffDocuments(originalDocument, parsed).slice(0, 12);
  }, [originalDocument, parsed]);

  const modified = changes.length > 0;

  const applyEdit = (edit: Edit) => {
    if (!parsed) return;
    const next = edit.apply(parsed);
    if (!next) return;
    onChangeText(JSON.stringify(next, null, 2));
  };

  const restore = () => {
    if (!originalDocument) return;
    onChangeText(JSON.stringify(originalDocument, null, 2));
  };

  return (
    <Panel
      title="Tamper test"
      subtitle="Edit one field and watch every check above change. Local only — nothing is sent anywhere."
      tone={modified ? "bad" : "default"}
      right={
        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
          <FlaskConical className="w-3.5 h-3.5" />
          {modified ? `${changes.length} field${changes.length === 1 ? "" : "s"} changed` : "unmodified"}
        </span>
      }
    >
      {!originalDocument ? (
        <p className="text-[13px] text-slate-500 leading-relaxed">
          Load a review by id to compare an edited document against the one that
          was issued. Pasting a bundle still verifies, but there is nothing to
          diff it against.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {EDITS.map((edit) => (
              <button
                key={edit.id}
                type="button"
                disabled={disabled || !parsed}
                onClick={() => applyEdit(edit)}
                title={edit.description}
                className="inline-flex flex-col items-start gap-0.5 rounded-lg border border-slate-800 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-900 disabled:opacity-40 px-3 py-2 text-left transition-colors"
              >
                <span className="text-[12px] text-slate-200">{edit.label}</span>
                <span className="font-mono text-[10px] text-slate-500">
                  {edit.description}
                </span>
              </button>
            ))}
            <button
              type="button"
              disabled={disabled || !modified}
              onClick={restore}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-900 disabled:opacity-40 px-3 py-2 text-[12px] text-slate-300 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restore original
            </button>
          </div>

          {modified && (
            <div>
              <h3 className="text-[10px] uppercase tracking-[0.14em] text-red-400/80 mb-2">
                What differs from the document that was issued
              </h3>
              <ul className="space-y-1.5">
                {changes.map((change) => (
                  <ChangeRow key={change.path} change={change} />
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

function ChangeRow({ change }: { change: Change }) {
  const commitments = affectedCommitments(change);

  return (
    <li className="rounded-lg border border-red-500/20 bg-red-500/[0.04] px-3 py-2.5 min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <code className="font-mono text-[11px] text-slate-200 break-all">
          {change.path}
        </code>
        <span className="text-[10px] uppercase tracking-[0.1em] text-red-400 shrink-0">
          {change.kind}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 font-mono text-[11px] min-w-0">
        <span className="text-slate-500 line-through break-all">
          {formatValue(change.before)}
        </span>
        <span className="text-slate-600">→</span>
        <span className="text-red-300 break-all">{formatValue(change.after)}</span>
      </div>
      <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
        Breaks:{" "}
        {commitments.map((c, i) => (
          <span key={c}>
            {i > 0 && ", "}
            <span className={cn(i === 0 ? "text-slate-400" : "text-amber-400/80")}>{c}</span>
          </span>
        ))}
      </p>
    </li>
  );
}
