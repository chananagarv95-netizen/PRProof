"use client";

import { Panel } from "@/components/ui/Panel";
import { StatusIcon, type Tone } from "@/components/ui/Status";
import { cn } from "@/lib/utils";
import type { DerivedCommitments } from "@/lib/commitments";
import type { OnchainAttestation } from "@/types";
import { CHAIN_NAME } from "@/lib/contract";

/**
 * Everything the evidence binds together, in the order it was built.
 *
 * The stepper above says whether each *check* passed. This says what each
 * check was actually over: which repository, which commits, which reviewers,
 * which hash, which wallet. A verifier who cannot see the values is being
 * asked to trust a green tick, which is the thing this product exists not to
 * ask for.
 *
 * Rows are rendered from the document currently in the textarea, so an edit
 * shows up here immediately -- including a row whose value is now wrong.
 */

type RowState = "ok" | "info" | "pending" | "bad" | "idle";

const STATE_TONE: Record<RowState, Tone> = {
  ok: "good",
  info: "idle",
  pending: "pending",
  bad: "bad",
  idle: "idle",
};

interface Row {
  label: string;
  value: string;
  state: RowState;
  mono?: boolean;
  note?: string;
}

interface Group {
  title: string;
  caption: string;
  rows: Row[];
}

const short = (v: unknown, head = 10, tail = 8) => {
  const s = String(v ?? "");
  if (s.length <= head + tail + 1) return s;
  // `slice(-0)` is `slice(0)`, which returns the whole string -- so a
  // zero-length tail has to be handled rather than passed through.
  return tail === 0 ? `${s.slice(0, head)}…` : `${s.slice(0, head)}…${s.slice(-tail)}`;
};

export function ProvenanceChain({
  bundle,
  computedHash,
  matchesOriginal,
  derived,
  attestation,
  attestationId,
  chainState,
  fullyVerified,
}: {
  bundle: Record<string, unknown> | null;
  computedHash: string | null;
  /** null when the document was pasted rather than loaded by review id. */
  matchesOriginal: boolean | null;
  derived: DerivedCommitments | null;
  attestation: OnchainAttestation | null;
  attestationId: string | null;
  chainState: "ok" | "pending" | "unreadable" | "absent" | "unconfigured";
  fullyVerified: boolean;
}) {
  if (!bundle) {
    return (
      <Panel
        title="Provenance chain"
        subtitle="What the evidence binds together, from source to attestation"
      >
        <p className="text-[13px] text-slate-500 leading-relaxed">
          Load or paste an evidence bundle to see the chain it commits to.
        </p>
      </Panel>
    );
  }

  const source = (bundle.source ?? {}) as Record<string, unknown>;
  const scope = (source.analysis_scope ?? {}) as Record<string, unknown>;
  const reviews = Array.isArray(bundle.reviews)
    ? (bundle.reviews as Record<string, unknown>[])
    : [];
  const consensus = (bundle.consensus ?? {}) as Record<string, unknown>;

  // The document is the source of these values, so they are "stated" rather
  // than "verified" until a later group checks them against something else.
  const stated: RowState = "info";

  const groups: Group[] = [
    {
      title: "Source",
      caption: "The code that was reviewed",
      rows: [
        { label: "Repository", value: String(source.repository ?? "—"), state: stated },
        { label: "Pull request", value: `#${source.pull_request ?? "—"}`, state: stated },
        { label: "Base commit", value: short(source.base_commit, 12, 0), state: stated, mono: true },
        { label: "Head commit", value: short(source.head_commit, 12, 0), state: stated, mono: true },
        { label: "Diff hash", value: short(source.diff_hash), state: stated, mono: true },
        {
          label: "Scope",
          value: `${scope.files_analyzed ?? "?"} of ${scope.files_in_pr ?? "?"} files`,
          state: scope.truncated ? "bad" : stated,
          note: scope.truncated
            ? String(scope.omitted_reason ?? "Analysis was truncated.")
            : undefined,
        },
      ],
    },
    {
      title: "Review",
      caption: "What each reviewer independently concluded",
      rows: [
        ...reviews.map((r) => ({
          label: `Reviewer ${r.role ?? "?"}`,
          value: `${r.risk_level ?? "?"} · ${r.risk_score ?? "?"}/100 · ${r.findings_count ?? 0} findings`,
          state: stated,
          note: `${r.provider ?? "?"} · ${r.model ?? "?"} · hash ${short(r.review_hash)}`,
        })),
        {
          label: "Consensus",
          value: String(consensus.verdict ?? "SINGLE_REVIEWER").replace(/_/g, " "),
          state: consensus.verdict === "DISAGREEMENT" ? "bad" : stated,
          note:
            consensus.agreement_bps !== undefined
              ? `${(Number(consensus.agreement_bps) / 100).toFixed(1)}% agreement · method ${consensus.method ?? "—"}`
              : "No second reviewer ran, so no consensus was computed.",
        },
        { label: "Final risk", value: String(bundle.final_risk ?? "—"), state: stated },
      ],
    },
    {
      title: "Evidence",
      caption: "The artifact the commitment is taken over",
      rows: [
        { label: "Schema", value: String(bundle.schema_version ?? "—"), state: stated, mono: true },
        { label: "Created", value: String(bundle.created_at ?? "—"), state: stated, mono: true },
        {
          label: "Evidence hash",
          value: computedHash ? short(computedHash, 12, 10) : "—",
          state: computedHash ? (matchesOriginal === false ? "bad" : "ok") : "idle",
          mono: true,
          note:
            matchesOriginal === true
              ? "Recomputed in this browser; matches the document as issued."
              : matchesOriginal === false
                ? "Recomputed here — and it does not match the document as issued."
                : "Recomputed in this browser from the text above.",
        },
      ],
    },
    {
      title: "Attestation",
      caption: `The public commitment on ${CHAIN_NAME}`,
      rows:
        chainState === "unconfigured"
          ? [{ label: "Registry", value: "Not configured", state: "idle" as RowState, note: `No contract address is set for ${CHAIN_NAME}.` }]
          : chainState === "pending"
            ? [{ label: "Lookup", value: `Searching ${CHAIN_NAME}…`, state: "pending" as RowState }]
            : chainState === "unreadable"
              ? [{ label: "Lookup", value: "Chain unreadable", state: "idle" as RowState, note: "The RPC endpoint could not be reached. Nothing is concluded from this." }]
              : attestation
                ? [
                    { label: "Attested by", value: short(attestation.reviewer, 10, 8), state: "ok" as RowState, mono: true },
                    { label: "Network", value: CHAIN_NAME, state: "ok" as RowState },
                    {
                      label: "Anchored at",
                      value: new Date(Number(attestation.timestamp) * 1000)
                        .toISOString()
                        .replace(".000Z", "Z"),
                      state: "ok" as RowState,
                      mono: true,
                    },
                    { label: "Attestation id", value: short(attestationId ?? ""), state: "ok" as RowState, mono: true },
                    {
                      label: "On-chain evidence hash",
                      value: short(attestation.evidenceHash, 12, 10),
                      state:
                        derived && attestation.evidenceHash.toLowerCase() === derived.evidence_hash.toLowerCase()
                          ? "ok"
                          : "bad",
                      mono: true,
                    },
                  ]
                : [
                    {
                      label: "Lookup",
                      value: "No attestation commits to this document",
                      state: "bad" as RowState,
                      note: "It may be genuine but never anchored, or modified after anchoring.",
                    },
                  ],
    },
  ];

  return (
    <Panel
      title="Provenance chain"
      subtitle="What the evidence binds together, from source to attestation"
      flush
    >
      <div className="divide-y divide-slate-800/70">
        {groups.map((group) => (
          <section key={group.title} className="px-5 py-4">
            <div className="flex items-baseline gap-2 mb-2.5">
              <h3 className="text-[11px] uppercase tracking-[0.14em] text-slate-400">
                {group.title}
              </h3>
              <span className="text-[11px] text-slate-600">{group.caption}</span>
            </div>
            <ul className="space-y-1">
              {group.rows.map((row) => (
                <li
                  key={`${group.title}-${row.label}`}
                  className="flex items-start gap-2.5 min-w-0"
                >
                  <StatusIcon
                    tone={STATE_TONE[row.state]}
                    className="w-3.5 h-3.5 mt-0.5 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-[11px] uppercase tracking-[0.1em] text-slate-500 w-[124px] shrink-0">
                        {row.label}
                      </span>
                      <span
                        className={cn(
                          "text-[13px] break-all",
                          row.mono && "font-mono text-[12px]",
                          row.state === "bad" ? "text-red-300" : "text-slate-200"
                        )}
                      >
                        {row.value}
                      </span>
                    </div>
                    {row.note && (
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed pl-0 sm:pl-[132px] break-words">
                        {row.note}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section
          className={cn(
            "px-5 py-4",
            fullyVerified ? "bg-emerald-500/[0.04]" : "bg-slate-950/30"
          )}
        >
          <div className="flex items-start gap-2.5">
            <StatusIcon
              tone={fullyVerified ? "good" : "idle"}
              className="w-4 h-4 mt-0.5 shrink-0"
            />
            <div>
              <h3
                className={cn(
                  "text-[13px] font-semibold tracking-tight",
                  fullyVerified ? "text-emerald-400" : "text-slate-400"
                )}
              >
                {fullyVerified
                  ? "Every link in this chain was checked here"
                  : "The chain is not fully checked"}
              </h3>
              <p className="text-[12px] text-slate-500 mt-1 leading-relaxed max-w-3xl">
                {fullyVerified
                  ? `The document hashes to a value an attestation on ${CHAIN_NAME} commits to, and every other field that attestation stores — repository, pull request, commit range, risk, reviewer count, consensus and schema — matches this document. It still says nothing about whether the reviewers were right.`
                  : "Source and review values above are read from this document. They become checkable only once an attestation is found that commits to them."}
              </p>
            </div>
          </div>
        </section>
      </div>
    </Panel>
  );
}
