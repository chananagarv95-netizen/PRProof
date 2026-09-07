"use client";

import type { ReviewResponse } from "@/types";
import { PRDetails } from "./PRDetails";
import { ReviewSummary } from "./ReviewSummary";
import { ReviewerCard } from "./ReviewerCard";
import { ConsensusPanel } from "./ConsensusPanel";
import { FindingsPanel } from "./FindingsPanel";
import { DiffViewer } from "./DiffViewer";
import { EvidencePanel } from "./EvidencePanel";
import { BlockchainProof } from "./BlockchainProof";
import { Panel } from "@/components/ui/Panel";
import { Section } from "@/components/ui/Page";
import { Info } from "lucide-react";

/**
 * The full result of a review, in the order the claim is built:
 * source → each reviewer independently → where they agree → what they found
 * → the code they were shown → the evidence that binds it all → the on-chain
 * commitment.
 *
 * The order is the argument. Someone scrolling from the top reaches the
 * blockchain panel having already seen everything the commitment is over,
 * which is why the anchor is the last thing rather than the first.
 */
const STEPS = [
  { id: "reviewers", label: "Reviewers" },
  { id: "consensus", label: "Consensus" },
  { id: "findings", label: "Findings" },
  { id: "files", label: "Files" },
  { id: "evidence", label: "Evidence" },
  { id: "proof", label: "Proof" },
];

export function ReviewDisplay({ review }: { review: ReviewResponse }) {
  return (
    <div className="space-y-6">
      <PRDetails pr={review.pr_info} />
      <ReviewSummary review={review} />

      <nav
        aria-label="Review sections"
        className="flex flex-wrap items-center gap-1 text-[11px] border border-slate-800 bg-slate-900/40 rounded-lg px-2 py-1.5"
      >
        {STEPS.map((step, i) => (
          <span key={step.id} className="flex items-center">
            {i > 0 && <span className="text-slate-700 px-1">→</span>}
            <a
              href={`#${step.id}`}
              className="px-2 py-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
            >
              {step.label}
            </a>
          </span>
        ))}
      </nav>

      {review.notes.length > 0 && (
        <Panel title="Scope and caveats">
          <ul className="space-y-2">
            {review.notes.map((note, i) => (
              <li
                key={i}
                className="flex items-start gap-2 text-[13px] text-slate-300 leading-relaxed"
              >
                <Info className="w-4 h-4 mt-0.5 shrink-0 text-slate-500" />
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Section label="Independent reviewers" className="scroll-mt-20" >
        <div id="reviewers" className="grid grid-cols-1 lg:grid-cols-2 gap-4 scroll-mt-20">
          <ReviewerCard review={review.review_a} title="Reviewer A" />
          {review.review_b ? (
            <ReviewerCard review={review.review_b} title="Reviewer B" />
          ) : (
            <Panel title="Reviewer B">
              <p className="text-[13px] text-slate-400 leading-relaxed">
                No second review was produced, so there is no consensus to
                report. A single model&apos;s opinion is recorded as exactly
                that — the evidence bundle anchors it as SINGLE_REVIEWER with a
                zero agreement score rather than implying corroboration.
              </p>
            </Panel>
          )}
        </div>
      </Section>

      {review.consensus && (
        <div id="consensus" className="scroll-mt-20">
          <ConsensusPanel
            consensus={review.consensus}
            detail={review.consensus_detail}
          />
        </div>
      )}

      <div id="findings" className="scroll-mt-20">
        <FindingsPanel
          reviewA={review.review_a}
          reviewB={review.review_b}
          detail={review.consensus_detail}
        />
      </div>

      <div id="files" className="scroll-mt-20">
        <DiffViewer
          files={review.pr_info.files}
          truncated={review.pr_info.truncated}
          omittedReason={review.pr_info.omitted_reason}
        />
      </div>

      <div id="evidence" className="scroll-mt-20">
        <EvidencePanel review={review} />
      </div>

      <div id="proof" className="scroll-mt-20">
        <BlockchainProof review={review} />
      </div>
    </div>
  );
}
