"use client";

import Link from "next/link";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { useQuery } from "@tanstack/react-query";
import {
  useReviewerAttestations,
  useReviewerStats,
} from "@/hooks/useContract";
import { CHAIN_NAME, CONTRACT_ADDRESS, explorerAddressUrl } from "@/lib/contract";
import { listReviews } from "@/lib/api";
import { Panel, Stat, Caveat } from "@/components/ui/Panel";
import { PageShell } from "@/components/ui/Page";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusPill } from "@/components/ui/Status";
import { HashDisplay } from "@/components/ui/HashDisplay";
import { RiskBadge } from "@/components/review/RiskBadge";
import {
  ArrowRight,
  ExternalLink,
  Link2,
  ScanSearch,
  ShieldOff,
  Wallet,
} from "lucide-react";

/**
 * Two histories, kept visually distinct on purpose.
 *
 * The on-chain section is what a third party can check. The local section is
 * this backend's own record, which proves nothing by itself -- so it is
 * labelled as such rather than merged into one flattering total.
 */
export default function DashboardPage() {
  const { address, isConnected } = useAccount();
  const { stats } = useReviewerStats(address);
  const { data: attestationIds, isLoading: idsLoading } =
    useReviewerAttestations(address, 0, 25);

  const {
    data: localReviews,
    error: localError,
    isLoading: reviewsLoading,
  } = useQuery({
    queryKey: ["reviews"],
    queryFn: () => listReviews(50),
    retry: false,
  });

  const anchored = localReviews?.filter((r) => r.anchor).length ?? 0;
  const withConsensus = localReviews?.filter((r) => r.agreement_bps !== null) ?? [];
  const avgAgreement =
    withConsensus.length > 0
      ? Math.round(
          withConsensus.reduce((sum, r) => sum + (r.agreement_bps ?? 0), 0) /
            withConsensus.length
        )
      : null;
  const disagreements =
    localReviews?.filter((r) => r.consensus_verdict === "DISAGREEMENT").length ?? 0;

  return (
    <PageShell
      title="Dashboard"
      description="Attestations submitted from your wallet, and reviews held by this backend."
      actions={
        <StatusPill
          tone={CONTRACT_ADDRESS ? "good" : "warn"}
          label={CONTRACT_ADDRESS ? `Registry on ${CHAIN_NAME}` : "No registry"}
        />
      }
    >
      <div className="space-y-5">
        <Panel
          title={`On-chain attestations · ${CHAIN_NAME}`}
          subtitle="Publicly checkable by anyone, without this server"
          right={
            CONTRACT_ADDRESS && explorerAddressUrl(CONTRACT_ADDRESS) ? (
              <a
                href={explorerAddressUrl(CONTRACT_ADDRESS)!}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-300"
              >
                contract <ExternalLink className="w-3 h-3" />
              </a>
            ) : null
          }
        >
          {!CONTRACT_ADDRESS ? (
            <EmptyState
              icon={<ShieldOff className="w-5 h-5" />}
              title="No registry contract configured"
              detail={
                <>
                  Deploy PRProofRegistry and set{" "}
                  <code className="font-mono text-xs text-slate-400">
                    NEXT_PUBLIC_CONTRACT_ADDRESS
                  </code>
                  . Reviews and their evidence hashes work without it — only the
                  public timestamp is missing.
                </>
              }
              compact
            />
          ) : !isConnected ? (
            <EmptyState
              icon={<Wallet className="w-5 h-5" />}
              title="No wallet connected"
              detail="Connect a wallet to read the attestations it has submitted. Reading the chain needs no signature."
              action={<ConnectButton />}
              compact
            />
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 mb-5">
                <Stat label="Total" value={stats?.total ?? "—"} />
                <Stat label="Low risk" value={stats?.lowRisk ?? "—"} tone="good" />
                <Stat label="Medium" value={stats?.mediumRisk ?? "—"} tone="warn" />
                <Stat label="High" value={stats?.highRisk ?? "—"} tone="warn" />
                <Stat label="Critical" value={stats?.criticalRisk ?? "—"} tone="bad" />
                <Stat
                  label="Disagreements"
                  value={stats?.disagreements ?? "—"}
                  hint="reviewers conflicted"
                />
              </div>

              {idsLoading ? (
                <p className="text-[13px] text-slate-500">Reading {CHAIN_NAME}…</p>
              ) : !attestationIds || attestationIds.length === 0 ? (
                <EmptyState
                  icon={<Link2 className="w-5 h-5" />}
                  title="This wallet has not anchored anything yet"
                  detail="Run a review, then anchor its evidence commitment from the blockchain panel."
                  action={
                    <Link
                      href="/review"
                      className="inline-flex items-center gap-2 bg-sky-500 hover:bg-sky-400 text-slate-950 px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
                    >
                      Review a pull request
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  }
                  compact
                />
              ) : (
                <ul className="space-y-1.5">
                  {attestationIds.map((id) => (
                    <li key={id}>
                      <HashDisplay label="Attestation" value={id} truncate={false} />
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-5">
                <Caveat>
                  Risk bands are computed on chain from the anchored risk scores.
                  A high count here means this wallet attested to high-risk
                  reviews, not that the code was high risk.
                </Caveat>
              </div>
            </>
          )}
        </Panel>

        <Panel
          title="Reviews on this backend"
          subtitle="Local records — no cryptographic weight on their own"
          right={
            localReviews && localReviews.length > 0 ? (
              <span className="text-[11px] text-slate-500 tabular-nums">
                {anchored} of {localReviews.length} anchored
              </span>
            ) : null
          }
        >
          {localError ? (
            <EmptyState
              icon={<ScanSearch className="w-5 h-5" />}
              title="The API is unreachable"
              detail="Start the backend, or check that CORS_ORIGINS lists this page's origin. Verification of a bundle you already hold does not need it."
              compact
            />
          ) : reviewsLoading ? (
            /* "No reviews yet" is a claim, and it must not be made while the
               answer is still in flight. */
            <p className="text-[13px] text-slate-500">Loading reviews…</p>
          ) : !localReviews || localReviews.length === 0 ? (
            <EmptyState
              icon={<ScanSearch className="w-5 h-5" />}
              title="No reviews yet"
              detail="Review a pull request to create the first record."
              action={
                <Link
                  href="/review"
                  className="inline-flex items-center gap-2 bg-sky-500 hover:bg-sky-400 text-slate-950 px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
                >
                  Review a pull request
                  <ArrowRight className="w-4 h-4" />
                </Link>
              }
              compact
            />
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-4">
                <Stat label="Reviews" value={localReviews.length} />
                <Stat label="Anchored" value={anchored} tone="accent" />
                <Stat
                  label="Mean agreement"
                  value={avgAgreement === null ? "—" : `${(avgAgreement / 100).toFixed(1)}%`}
                  hint={`${withConsensus.length} with a second reviewer`}
                />
                <Stat
                  label="Disagreements"
                  value={disagreements}
                  tone={disagreements > 0 ? "warn" : "default"}
                />
              </div>

              <ul className="divide-y divide-slate-800/70 border border-slate-800/80 rounded-lg overflow-hidden">
                {localReviews.map((r) => (
                  <li key={r.review_id}>
                    <Link
                      href={`/verify?review=${r.review_id}`}
                      className="group flex items-center gap-3 px-4 py-2.5 hover:bg-slate-900/50 transition-colors min-w-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] text-slate-200 truncate group-hover:text-sky-400 transition-colors">
                          {r.repository}
                          <span className="text-slate-600"> #{r.pull_request}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {new Date(r.created_at).toLocaleString()}
                          {r.consensus_verdict &&
                            ` · ${r.consensus_verdict.replace(/_/g, " ").toLowerCase()}`}
                          {r.agreement_bps !== null &&
                            ` · ${(r.agreement_bps / 100).toFixed(1)}% agreement`}
                        </div>
                      </div>
                      {r.anchor ? (
                        <StatusPill tone="good" label="Anchored" />
                      ) : (
                        <StatusPill tone="idle" label="Local only" />
                      )}
                      <RiskBadge level={r.final_risk} size="sm" />
                      <ArrowRight className="w-3.5 h-3.5 text-slate-700 group-hover:text-sky-400 transition-colors shrink-0" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      </div>
    </PageShell>
  );
}
