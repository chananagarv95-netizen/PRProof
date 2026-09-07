"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { PRInput } from "@/components/review/PRInput";
import { PRDetails } from "@/components/review/PRDetails";
import { ReviewDisplay } from "@/components/review/ReviewDisplay";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { Panel } from "@/components/ui/Panel";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { PageShell } from "@/components/ui/Page";
import { StatusPill } from "@/components/ui/Status";
import { EmptyState } from "@/components/ui/EmptyState";
import { RiskBadge } from "@/components/review/RiskBadge";
import { createReview, fetchPR, getHealth, listReviews } from "@/lib/api";
import type { PRInfo, ReviewResponse } from "@/types";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Fingerprint,
  Link2,
  Scale,
  ScanSearch,
} from "lucide-react";

const PIPELINE = [
  {
    icon: ScanSearch,
    title: "Read the pull request",
    body: "Repository, PR number, both commit SHAs and the diff itself, from the GitHub API. No repository code is executed.",
  },
  {
    icon: Bot,
    title: "Two independent reviewers",
    body: "Reviewer B re-reads the same diff adversarially and never sees reviewer A's conclusions.",
  },
  {
    icon: Scale,
    title: "Compare deterministically",
    body: "Findings are matched by arithmetic, not by a third model, so the same pair always produces the same consensus.",
  },
  {
    icon: Fingerprint,
    title: "Hash the artifact",
    body: "Everything above is canonicalized into one document and hashed. One changed character changes the hash.",
  },
  {
    icon: Link2,
    title: "Anchor the commitment",
    body: "Your wallet submits the 32-byte hash to Sepolia. No code, no review text, no credentials go on chain.",
  },
];

export default function ReviewPage() {
  const [prUrl, setPrUrl] = useState("");

  // Capability report from the API, so the page can say what will actually
  // happen rather than promising a second reviewer that is not configured.
  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: getHealth,
    retry: false,
  });

  const { data: recent, isLoading: recentLoading } = useQuery({
    queryKey: ["reviews", 5],
    queryFn: () => listReviews(5),
    retry: false,
  });

  const {
    mutate: runReview,
    data: reviewData,
    isPending: isReviewing,
    error: reviewError,
    reset: resetReview,
  } = useMutation<ReviewResponse, Error, string>({ mutationFn: createReview });

  const {
    mutate: doFetchPR,
    data: prInfo,
    isPending: isFetchingPR,
    error: prError,
    reset: resetPR,
  } = useMutation<PRInfo, Error, string>({ mutationFn: fetchPR });

  const handleFetch = (url: string) => {
    setPrUrl(url);
    resetReview();
    doFetchPR(url);
  };

  const providers = health?.capabilities.ai_providers_configured ?? [];
  const noProviders = health !== undefined && providers.length === 0;
  const twoProviders = health?.capabilities.independent_provider_available;
  const secondReview = health?.capabilities.second_review_available;

  return (
    <PageShell
      title="Review a pull request"
      description="Two AI reviewers read the same diff independently. A deterministic layer compares them, and the result is committed to a hash you can check yourself."
      actions={
        health && (
          <StatusPill
            tone={noProviders ? "warn" : twoProviders ? "good" : "idle"}
            label={
              noProviders
                ? "No provider configured"
                : twoProviders
                  ? `${providers.length} providers`
                  : "1 provider"
            }
          />
        )
      }
    >
      <div className="space-y-6">
        <Panel flush bodyClassName="px-5 py-5">
          <PRInput
            onFetch={handleFetch}
            isFetching={isFetchingPR}
            disabled={noProviders}
          />

          {health && (
            <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">
              {twoProviders
                ? `Two providers configured (${providers.join(", ")}). Reviewer B runs on a different vendor's model.`
                : secondReview
                  ? "One provider configured. Reviewer B runs on the same provider under an independent adversarial prompt — independence is prompt-level only, and the evidence records that."
                  : "One reviewer only; no consensus will be computed."}
            </p>
          )}
        </Panel>

        {noProviders && (
          <ErrorMessage
            title="No AI provider configured"
            message="Set ANTHROPIC_API_KEY or GOOGLE_AI_API_KEY on the backend. Reviews cannot run without a real model; PRProof will not fabricate one."
          />
        )}

        {prError && (
          <ErrorMessage
            title="Could not fetch this pull request"
            message={prError.message}
          />
        )}

        {/* Nothing loaded yet: explain the pipeline and offer real work to
            look at, rather than leaving most of the screen empty. */}
        {!prInfo && !reviewData && !isReviewing && (
          <div className="grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-4">
            <Panel title="What a review produces" subtitle="Five stages, one artifact">
              <ol className="space-y-4">
                {PIPELINE.map((step, i) => (
                  <li key={step.title} className="flex gap-3">
                    <span className="w-7 h-7 rounded-lg bg-slate-800/70 border border-slate-700 flex items-center justify-center shrink-0">
                      <step.icon className="w-3.5 h-3.5 text-sky-400" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-[10px] text-slate-600 tabular-nums">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <h3 className="text-[13px] font-medium text-slate-100">
                          {step.title}
                        </h3>
                      </div>
                      <p className="text-[13px] text-slate-500 leading-relaxed mt-0.5">
                        {step.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>

            <Panel
              title="Recent reviews"
              subtitle="Held by this backend — open one to see the full artifact"
            >
              {recentLoading ? (
                /* Not "no reviews yet": that is a claim, and the answer has
                   not arrived. */
                <p className="text-[13px] text-slate-500">Loading…</p>
              ) : !recent || recent.length === 0 ? (
                <EmptyState
                  icon={<ScanSearch className="w-5 h-5" />}
                  title="No reviews yet"
                  detail="Paste a pull request URL above to create the first one."
                  compact
                />
              ) : (
                <ul className="divide-y divide-slate-800/70 -my-1">
                  {recent.map((r) => (
                    <li key={r.review_id} className="py-2.5">
                      <Link
                        href={`/verify?review=${r.review_id}`}
                        className="group flex items-center gap-3 min-w-0"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] text-slate-200 truncate group-hover:text-sky-400 transition-colors">
                            {r.repository}
                            <span className="text-slate-600"> #{r.pull_request}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {new Date(r.created_at).toLocaleDateString()}
                            {r.consensus_verdict &&
                              ` · ${r.consensus_verdict.replace(/_/g, " ").toLowerCase()}`}
                            {r.anchor ? " · anchored" : ""}
                          </div>
                        </div>
                        <RiskBadge level={r.final_risk} size="sm" />
                        <ArrowRight className="w-3.5 h-3.5 text-slate-700 group-hover:text-sky-400 transition-colors shrink-0" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        )}

        {prInfo && !reviewData && !isReviewing && (
          <div className="space-y-4">
            <PRDetails pr={prInfo} />

            {prInfo.truncated && (
              <div className="flex items-start gap-2 text-[13px] text-amber-400 bg-amber-500/[0.06] border border-amber-500/25 rounded-lg px-4 py-3">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                <span className="leading-relaxed">
                  Only part of this pull request will be reviewed.{" "}
                  {prInfo.omitted_reason} The evidence records the same scope.
                </span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                onClick={() => runReview(prUrl)}
                disabled={noProviders}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold py-3 rounded-lg transition-colors text-sm"
              >
                <Bot className="w-4 h-4" />
                {twoProviders ? "Run both reviewers" : "Run review"}
              </button>
              <button
                onClick={() => {
                  resetPR();
                  resetReview();
                }}
                className="sm:w-auto px-5 py-3 rounded-lg border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700 text-sm transition-colors"
              >
                Clear
              </button>
            </div>

            {reviewError && (
              <ErrorMessage title="Review failed" message={reviewError.message} />
            )}
          </div>
        )}

        {isReviewing && (
          <>
            {prInfo && <PRDetails pr={prInfo} compact />}
            <Panel>
              <LoadingSpinner
                message={
                  secondReview
                    ? "Both reviewers are reading the diff"
                    : "The reviewer is reading the diff"
                }
                detail={
                  secondReview
                    ? "Reviewer A and reviewer B run independently against the same patch. This usually takes 30–90 seconds."
                    : "This usually takes 20–60 seconds."
                }
              />
            </Panel>
          </>
        )}

        {reviewData && <ReviewDisplay review={reviewData} />}
      </div>
    </PageShell>
  );
}
