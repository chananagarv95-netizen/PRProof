"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useAccount, useSwitchChain } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import type { ReviewResponse } from "@/types";
import { useAnchorEvidence, useAttestationExists } from "@/hooks/useContract";
import {
  CHAIN_ID,
  CHAIN_NAME,
  CONTRACT_ADDRESS,
  explorerAddressUrl,
  explorerTxUrl,
} from "@/lib/contract";
import { recordAnchor } from "@/lib/api";
import { Panel, Caveat, Field } from "@/components/ui/Panel";
import { HashDisplay } from "@/components/ui/HashDisplay";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { StatusPill, Verdict } from "@/components/ui/Status";
import { ArrowRight, ExternalLink, Loader2, ShieldOff } from "lucide-react";

/**
 * Anchor the evidence commitment from the user's wallet.
 *
 * The backend never holds a private key, so the wallet -- not the server -- is
 * the identity in the attestation. Every argument comes from `review.onchain`
 * exactly as the server derived it from the hashed bundle; nothing is
 * recomputed here, so the UI cannot display one bundle and anchor another.
 */
export function BlockchainProof({ review }: { review: ReviewResponse }) {
  const { address, isConnected, chainId } = useAccount();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const { anchor, txHash, isPending, isConfirming, isConfirmed, error, available } =
    useAnchorEvidence();

  // The contract refuses a second attestation under the same id, which is
  // correct but arrives as an opaque revert. Reading it first turns a confusing
  // failure into a plain statement of fact -- and the evidence is anchored
  // either way, which is what the reader actually wants to know.
  const { data: alreadyAnchored } = useAttestationExists(
    review.onchain.attestation_id as `0x${string}`
  );

  // A ref, not state: nothing renders from it, and it must not schedule a
  // re-render from inside the effect that sets it.
  const recorded = useRef(false);

  const onRightChain = chainId === CHAIN_ID;
  const explorer = txHash ? explorerTxUrl(txHash) : null;

  // Record which transaction anchored this evidence. Convenience only --
  // verification recomputes the hash and reads the chain, never this record.
  useEffect(() => {
    if (!isConfirmed || !txHash || recorded.current || !CONTRACT_ADDRESS || !address) return;
    recorded.current = true;
    recordAnchor(review.review_id, {
      transaction_hash: txHash,
      chain_id: CHAIN_ID,
      contract_address: CONTRACT_ADDRESS,
      wallet_address: address,
    }).catch(() => {
      // A failed bookkeeping write must not imply the anchor failed: the
      // transaction is on chain regardless of whether we noted it.
    });
  }, [isConfirmed, txHash, review.review_id, address]);

  const anchoredState =
    isConfirmed && txHash ? "confirmed" : alreadyAnchored === true ? "existing" : "none";

  if (!available) {
    return (
      <Panel
        title="Blockchain proof"
        subtitle={`${CHAIN_NAME} · registry not configured`}
        right={<StatusPill tone="warn" label="Not configured" />}
        tone="warn"
      >
        <Verdict
          tone="warn"
          title="No registry contract is configured"
          detail={
            <>
              Deploy PRProofRegistry and set{" "}
              <code className="font-mono text-xs text-slate-300">
                NEXT_PUBLIC_CONTRACT_ADDRESS
              </code>{" "}
              to anchor evidence. The review and its evidence hash above are real
              and complete without it — only the public timestamp is missing.
            </>
          }
        />
      </Panel>
    );
  }

  return (
    <Panel
      title="Blockchain proof"
      subtitle={`PRProofRegistry on ${CHAIN_NAME}`}
      tone={anchoredState !== "none" ? "good" : "default"}
      right={
        <div className="flex items-center gap-2">
          {anchoredState !== "none" ? (
            <StatusPill tone="good" label="Anchored" />
          ) : (
            <StatusPill tone="idle" label="Not anchored" />
          )}
          {CONTRACT_ADDRESS && explorerAddressUrl(CONTRACT_ADDRESS) && (
            <a
              href={explorerAddressUrl(CONTRACT_ADDRESS)!}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-300"
            >
              contract <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      }
      flush
    >
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
        <div className="px-5 py-4 border-b lg:border-b-0 lg:border-r border-slate-800/70 min-w-0">
          <h3 className="text-[10px] uppercase tracking-[0.14em] text-slate-500 mb-2.5">
            Committed on chain
          </h3>
          <div className="space-y-1.5">
            <HashDisplay label="Attestation id" value={review.onchain.attestation_id} />
            <HashDisplay label="Evidence" value={review.onchain.evidence_hash} />
            <HashDisplay label="Repository" value={review.onchain.repository_hash} />
            <HashDisplay label="Pull request" value={review.onchain.pull_request_hash} />
            <HashDisplay label="Source commits" value={review.onchain.source_commit_hash} />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mt-3">
            <Field label="Risk" value={review.onchain.risk_score} />
            <Field label="Reviewers" value={review.onchain.reviewer_count} />
            <Field label="Consensus" value={review.onchain.consensus} />
            <Field label="Agreement" value={`${review.onchain.agreement_bps} bps`} />
          </div>
        </div>

        <div className="px-5 py-4 min-w-0">
          <h3 className="text-[10px] uppercase tracking-[0.14em] text-slate-500 mb-2.5">
            Anchor
          </h3>

          {anchoredState === "confirmed" && txHash ? (
            <div className="space-y-3">
              <Verdict
                tone="good"
                title={`Anchored on ${CHAIN_NAME}`}
                detail="The commitment is now public and timestamped by the network."
              />
              <HashDisplay label="Transaction" value={txHash} />
              {address && <HashDisplay label="Wallet" value={address} />}
              <div className="flex flex-wrap items-center gap-4 pt-1">
                {explorer && (
                  <a
                    href={explorer}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[13px] text-sky-400 hover:text-sky-300"
                  >
                    Block explorer <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <Link
                  href={`/verify?review=${review.review_id}`}
                  className="inline-flex items-center gap-1.5 text-[13px] text-sky-400 hover:text-sky-300"
                >
                  Verify independently <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ) : anchoredState === "existing" ? (
            <div className="space-y-3">
              <Verdict
                tone="good"
                title="Already anchored"
                detail="An attestation under this id is already on chain, so there is nothing left to submit."
              />
              <Link
                href={`/verify?review=${review.review_id}`}
                className="inline-flex items-center gap-1.5 text-[13px] text-sky-400 hover:text-sky-300"
              >
                Verify this evidence <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : !isConnected ? (
            <div className="space-y-3">
              <p className="text-[13px] text-slate-400 leading-relaxed">
                Connect a wallet to anchor this commitment. The wallet address
                becomes the attesting identity on chain.
              </p>
              <ConnectButton />
            </div>
          ) : !onRightChain ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2 text-[13px] text-amber-400">
                <ShieldOff className="w-4 h-4 mt-0.5 shrink-0" />
                <span>
                  Your wallet is on chain {chainId}. The registry is on{" "}
                  {CHAIN_NAME}.
                </span>
              </div>
              <button
                onClick={() => switchChain({ chainId: CHAIN_ID })}
                disabled={isSwitching}
                className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                {isSwitching && <Loader2 className="w-4 h-4 animate-spin" />}
                Switch to {CHAIN_NAME}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-[13px] text-slate-400 leading-relaxed">
                Submits the 32-byte commitment above. Nothing else leaves this
                browser.
              </p>
              <button
                onClick={() => anchor(review.onchain)}
                disabled={isPending || isConfirming}
                className="w-full inline-flex items-center justify-center gap-2 bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors"
              >
                {(isPending || isConfirming) && (
                  <Loader2 className="w-4 h-4 animate-spin" />
                )}
                {isPending
                  ? "Confirm in your wallet…"
                  : isConfirming
                    ? `Waiting for ${CHAIN_NAME}…`
                    : "Anchor evidence on chain"}
              </button>
              {txHash && !isConfirmed && (
                <HashDisplay label="Transaction" value={txHash} />
              )}
            </div>
          )}

          {error && (
            <div className="mt-3">
              <ErrorMessage title="Transaction failed" message={error.message} />
            </div>
          )}
        </div>
      </div>

      <div className="px-5 py-4 border-t border-slate-800/70 bg-slate-950/30">
        <Caveat>
          Anchoring proves that this wallet submitted this exact evidence
          commitment at this block time, and that it has not changed since. It
          does not prove the review is correct, that the reviewers reasoned well,
          or that the submitter is trustworthy.
        </Caveat>
      </div>
    </Panel>
  );
}
