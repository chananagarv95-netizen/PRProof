"use client";

import { useEffect, useState } from "react";
import type { ReviewResponse } from "@/types";
import { canonicalHash } from "@/lib/canonical";
import { Panel, Caveat, Field } from "@/components/ui/Panel";
import { HashDisplay } from "@/components/ui/HashDisplay";
import { StatusPill } from "@/components/ui/Status";
import { ChevronRight, FileJson } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The evidence bundle, plus a hash the browser computed for itself.
 *
 * The server sends the bundle and its hash. Trusting the server's hash would
 * make the whole product circular, so this component re-canonicalizes and
 * re-hashes the bundle locally with the Web Crypto API and shows whether the
 * two agree. A mismatch here means the server is not sending what it claims,
 * and it is surfaced loudly rather than swallowed.
 */
export function EvidencePanel({ review }: { review: ReviewResponse }) {
  const [localHash, setLocalHash] = useState<string | null>(null);
  const [hashError, setHashError] = useState<string | null>(null);
  const [showJson, setShowJson] = useState(false);

  useEffect(() => {
    let cancelled = false;
    canonicalHash(review.evidence)
      .then((h) => !cancelled && setLocalHash(h))
      .catch((e: Error) => !cancelled && setHashError(e.message));
    return () => {
      cancelled = true;
    };
  }, [review.evidence]);

  const agrees = localHash !== null && localHash === review.evidence_hash;
  const source = review.evidence.source;

  return (
    <Panel
      title="Evidence"
      subtitle={`Canonical JSON · schema ${review.evidence.schema_version} · SHA-256`}
      right={
        hashError ? (
          <StatusPill tone="bad" label="Hash failed" />
        ) : localHash === null ? (
          <StatusPill tone="pending" label="Hashing" />
        ) : agrees ? (
          <StatusPill tone="good" label="Reproduced here" />
        ) : (
          <StatusPill tone="bad" label="Browser hash differs" />
        )
      }
      tone={hashError || (localHash !== null && !agrees) ? "bad" : "default"}
      flush
    >
      <div className="px-5 py-4 border-b border-slate-800/70">
        <p className="text-[13px] text-slate-400 leading-relaxed mb-3.5 max-w-3xl">
          This is the exact artifact the commitment is taken over. It carries
          commitments, not content — no source code, no review prose, no
          credentials — so anchoring a review of a private repository publishes
          nothing about it.
        </p>
        <div className="space-y-1.5">
          <HashDisplay
            label="Evidence hash"
            value={review.evidence_hash}
            truncate={false}
            tone={agrees ? "good" : "default"}
          />
          {localHash && (
            <HashDisplay
              label="Recomputed here"
              value={localHash}
              truncate={false}
              tone={agrees ? "good" : "bad"}
            />
          )}
          {hashError && (
            <p className="text-xs text-red-400 px-1">
              The browser could not hash this bundle: {hashError}
            </p>
          )}
        </div>
      </div>

      <div className="px-5 py-4 border-b border-slate-800/70">
        <h3 className="text-[10px] uppercase tracking-[0.14em] text-slate-500 mb-2.5">
          Source fingerprint
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 mb-3">
          <Field label="Repository" value={source.repository} />
          <Field label="Pull request" value={`#${source.pull_request}`} />
          <Field
            label="Files analyzed"
            value={`${source.analysis_scope.files_analyzed} of ${source.analysis_scope.files_in_pr}`}
          />
          <Field label="Base" value={source.base_commit.slice(0, 12)} mono />
          <Field label="Head" value={source.head_commit.slice(0, 12)} mono />
          <Field label="Final risk" value={review.evidence.final_risk} />
        </div>
        <div className="space-y-1.5">
          <HashDisplay label="Diff" value={source.diff_hash} />
          <HashDisplay label="Source" value={source.source_hash} />
          {review.evidence.reviews.map((r) => (
            <HashDisplay
              key={r.role}
              label={`Review ${r.role}`}
              value={r.review_hash}
            />
          ))}
        </div>
      </div>

      <div className="px-5 py-4 border-b border-slate-800/70">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
          <Field label="Schema" value={review.evidence.schema_version} mono />
          <Field label="Created" value={review.evidence.created_at} mono />
          <Field
            label="Commitment"
            value={`${review.onchain.evidence_version} · uint16`}
            mono
          />
        </div>
      </div>

      <div className="px-5 py-4">
        <button
          onClick={() => setShowJson((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 transition-colors"
          aria-expanded={showJson}
        >
          <ChevronRight
            className={cn("w-3.5 h-3.5 transition-transform", showJson && "rotate-90")}
          />
          <FileJson className="w-3.5 h-3.5" />
          {showJson ? "Hide" : "Show"} canonical JSON — the exact bytes that are hashed
        </button>

        {showJson && (
          <pre className="mt-3 text-[11px] leading-relaxed font-mono text-slate-400 bg-slate-950 border border-slate-800 rounded-lg p-3 overflow-x-auto max-h-72 whitespace-pre-wrap break-all">
            {review.evidence_canonical_json}
          </pre>
        )}

        <div className="mt-4">
          <Caveat>
            Anyone holding the full review JSON can recompute these hashes and
            check them against the chain. The procedure is written out in
            docs/VERIFICATION.md.
          </Caveat>
        </div>
      </div>
    </Panel>
  );
}
