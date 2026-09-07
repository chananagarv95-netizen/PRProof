"use client";

import { CheckCircle2, ExternalLink, XCircle } from "lucide-react";
import type { DerivedCommitments } from "@/lib/commitments";
import { CONSENSUS_LABEL, explorerAddressUrl } from "@/lib/contract";
import type { OnchainAttestation } from "@/types";
import { HashDisplay } from "@/components/ui/HashDisplay";

/**
 * Field-by-field comparison of an on-chain attestation against the bundle in
 * front of the user.
 *
 * Matching the evidence hash alone is a weaker claim than it looks. It says a
 * 32-byte value on chain equals a 32-byte value computed here, and nothing
 * about whether that commitment describes *this* pull request. An attestation
 * also stores the repository, the PR number, the reviewed commit range, the
 * risk score, the reviewer count and the consensus outcome -- so all of those
 * are recomputed from the bundle and compared too. Every one of them is
 * derived in this browser; none is taken from the API.
 */

interface Row {
  label: string;
  onchain: string;
  derived: string;
  matches: boolean;
  mono?: boolean;
}

function buildRows(
  a: OnchainAttestation,
  derived: DerivedCommitments
): Row[] {
  const hex = (v: string) => v.toLowerCase();
  const pair = (label: string, onchain: string, expected: string, mono = false): Row => ({
    label,
    onchain,
    derived: expected,
    matches: hex(onchain) === hex(expected),
    mono,
  });

  return [
    pair("Evidence hash", a.evidenceHash, derived.evidence_hash, true),
    pair("Repository", a.repositoryHash, derived.repository_hash, true),
    pair("Pull request", a.pullRequestHash, derived.pull_request_hash, true),
    pair("Source commits", a.sourceCommitHash, derived.source_commit_hash, true),
    pair("Risk score", String(a.riskScore), String(derived.risk_score)),
    pair("Reviewers", String(a.reviewerCount), String(derived.reviewer_count)),
    pair(
      "Consensus",
      CONSENSUS_LABEL[Number(a.consensus)] ?? `unknown (${a.consensus})`,
      CONSENSUS_LABEL[derived.consensus] ?? `unknown (${derived.consensus})`
    ),
    pair("Agreement (bps)", String(a.agreementBps), String(derived.agreement_bps)),
    pair(
      "Evidence schema",
      String(a.evidenceVersion),
      String(derived.evidence_version)
    ),
  ];
}

export function attestationMatches(
  a: OnchainAttestation,
  derived: DerivedCommitments
): boolean {
  return buildRows(a, derived).every((r) => r.matches);
}

export function AttestationCheck({
  id,
  attestation,
  derived,
}: {
  id: `0x${string}`;
  attestation: OnchainAttestation;
  derived: DerivedCommitments;
}) {
  const rows = buildRows(attestation, derived);
  const allMatch = rows.every((r) => r.matches);
  const explorer = explorerAddressUrl(attestation.reviewer);
  // Contract stores a uint64 of block.timestamp, in seconds.
  const anchoredAt = new Date(Number(attestation.timestamp) * 1000);

  return (
    <div
      className={`border rounded-lg overflow-hidden ${
        allMatch ? "border-emerald-500/25" : "border-red-500/25"
      }`}
    >
      <div
        className={`px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 justify-between ${
          allMatch ? "bg-emerald-500/[0.06]" : "bg-red-500/[0.06]"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {allMatch ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span
            className={`text-sm font-medium ${
              allMatch ? "text-emerald-400" : "text-red-400"
            }`}
          >
            {allMatch
              ? "Every committed field matches this bundle"
              : "This attestation commits to different values"}
          </span>
        </div>
        <div className="text-xs text-slate-500 font-mono">
          {anchoredAt.toISOString().replace(".000Z", "Z")}
        </div>
      </div>

      <div className="px-4 py-3 space-y-2 border-t border-slate-800">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 uppercase tracking-wider">Attested by</span>
          <code className="font-mono text-slate-300 break-all">
            {attestation.reviewer}
          </code>
          {explorer && (
            <a
              href={explorer}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300"
            >
              explorer <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
        <HashDisplay label="Attestation id" value={id} />
      </div>

      <table className="w-full text-xs border-t border-slate-800 table-fixed">
        <thead>
          <tr className="text-[10px] text-slate-500 uppercase tracking-[0.12em] bg-slate-950/40">
            <th className="text-left font-medium px-4 py-2 w-[26%]">Field</th>
            <th className="text-left font-medium px-4 py-2 w-[37%]">On chain</th>
            <th className="text-left font-medium px-4 py-2 w-[37%]">
              Recomputed here
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/70">
          {rows.map((r) => (
            <tr key={r.label} className={r.matches ? "" : "bg-red-500/5"}>
              <td className="px-4 py-2 text-slate-400 whitespace-nowrap align-top">
                <span className="inline-flex items-center gap-1.5">
                  {r.matches ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                  ) : (
                    <XCircle className="w-3 h-3 text-red-400 shrink-0" />
                  )}
                  {r.label}
                </span>
              </td>
              <td
                className={`px-4 py-2 align-top break-all ${
                  r.mono ? "font-mono" : ""
                } ${r.matches ? "text-slate-300" : "text-red-300"}`}
              >
                {r.onchain}
              </td>
              <td
                className={`px-4 py-2 align-top break-all ${
                  r.mono ? "font-mono" : ""
                } text-slate-400`}
              >
                {r.derived}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
