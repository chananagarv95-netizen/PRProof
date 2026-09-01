'use client';
import { useSubmitReview } from '@/hooks/useContract';
import { ReviewResponse } from '@/types';
import { Shield, ExternalLink, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import { useAccount, useChainId } from 'wagmi';

export function BlockchainProof({ review }: { review: ReviewResponse }) {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const { anchorReview, isPending, isConfirming, isConfirmed, hash, error } = useSubmitReview();
  const isSepolia = chainId === 11155111;

  const handleAnchor = async () => {
    if (!isConnected || !isSepolia) return;
    try {
      await anchorReview(
        review.review_id,
        review.pr_info.owner,
        review.pr_info.repo,
        review.pr_info.number,
        review.review_hash,
        review.review.risk_score
      );
    } catch (err) {
      console.error('Failed to anchor review', err);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-indigo-500/10 text-indigo-400 rounded-lg flex items-center justify-center">
          <Shield className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-white">Blockchain Proof</h3>
          <p className="text-sm text-slate-400">Anchor this review to Sepolia</p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="bg-slate-950 rounded-lg p-4 font-mono text-xs break-all text-slate-400 border border-slate-800">
          <span className="text-slate-500 select-none block mb-1">Review Hash (SHA-256):</span>
          {review.review_hash}
        </div>
        <div className="bg-slate-950 rounded-lg p-4 font-mono text-xs break-all text-slate-400 border border-slate-800">
          <span className="text-slate-500 select-none block mb-1">Review ID:</span>
          {review.review_id}
        </div>

        {isConfirmed ? (
          <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-green-400">
              <CheckCircle2 className="w-5 h-5" />
              <span className="font-medium">Anchored Successfully</span>
            </div>
            {hash && (
              <a
                href={`https://sepolia.etherscan.io/tx/${hash}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-sm text-sky-400 hover:text-sky-300 transition-colors"
              >
                View on Etherscan <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {!isConnected ? (
              <div className="text-amber-400 text-sm flex items-center gap-2 bg-amber-500/10 p-3 rounded border border-amber-500/20">
                <AlertCircle className="w-4 h-4" /> Connect your wallet to anchor this review.
              </div>
            ) : !isSepolia ? (
              <div className="text-red-400 text-sm flex items-center gap-2 bg-red-500/10 p-3 rounded border border-red-500/20">
                <AlertCircle className="w-4 h-4" /> Please switch to the Sepolia testnet.
              </div>
            ) : (
              <button
                onClick={handleAnchor}
                disabled={isPending || isConfirming}
                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-800 disabled:text-slate-500 text-white font-medium py-3 rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {isPending || isConfirming ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    {isConfirming ? 'Confirming Transaction...' : 'Waiting for Approval...'}
                  </>
                ) : (
                  'Anchor Review on Blockchain'
                )}
              </button>
            )}

            {error && (
              <div className="text-red-400 text-sm mt-2 bg-red-500/10 p-3 rounded border border-red-500/20">
                Failed to anchor: {(error as Error).message?.substring(0, 150)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
