'use client';

import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Search, Loader2, CheckCircle, XCircle, ShieldCheck } from 'lucide-react';
import { getReview, verifyReview } from '@/lib/api';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { useGetReview } from '@/hooks/useContract';
import { ReviewResponse, VerifyResponse } from '@/types';
import { keccak256, stringToHex } from 'viem';

export default function VerifyPage() {
  const [reviewId, setReviewId] = useState('');
  const [submittedId, setSubmittedId] = useState('');

  // Fetch from backend
  const {
    data: reviewData,
    isLoading: isFetchingReview,
    error: reviewError,
  } = useQuery<ReviewResponse, Error>({
    queryKey: ['review', submittedId],
    queryFn: () => getReview(submittedId),
    enabled: !!submittedId,
    retry: false,
  });

  // Verify against backend canonical json
  const {
    mutate: runVerification,
    data: verificationData,
    isPending: isVerifying,
    error: verifyError,
  } = useMutation<VerifyResponse, Error, string>({
    mutationFn: (json) => verifyReview(submittedId, json),
  });

  // Read from contract — convert UUID to bytes32 via keccak256
  const contractReviewId = submittedId
    ? keccak256(stringToHex(submittedId))
    : undefined;

  const { data: contractData, isLoading: isContractLoading } = useGetReview(
    contractReviewId as `0x${string}` | undefined
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reviewId.trim()) {
      setSubmittedId(reviewId.trim());
    }
  };

  return (
    <div className="container mx-auto px-4 py-12 max-w-4xl">
      <div className="text-center mb-12">
        <h1 className="text-3xl font-bold text-white mb-4">Verify a Review</h1>
        <p className="text-slate-400">
          Enter a Review ID to verify its integrity against the on-chain commitment.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mb-8">
        <div className="relative flex items-center">
          <Search className="absolute left-4 w-5 h-5 text-slate-500" />
          <input
            type="text"
            required
            placeholder="Enter Review ID (e.g., a3b2c1d4-...)"
            className="w-full bg-slate-900 border border-slate-700 text-white placeholder-slate-500 pl-12 pr-32 py-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/50"
            value={reviewId}
            onChange={(e) => setReviewId(e.target.value)}
          />
          <button
            type="submit"
            className="absolute right-2 bg-slate-800 hover:bg-slate-700 text-white px-6 py-2 rounded-lg font-medium transition-colors"
          >
            Lookup
          </button>
        </div>
      </form>

      {reviewError && <ErrorMessage message={reviewError.message} />}

      {isFetchingReview && (
        <div className="flex justify-center p-8">
          <Loader2 className="w-8 h-8 text-sky-500 animate-spin" />
        </div>
      )}

      {reviewData && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-semibold text-white">Review Retrieved</h3>
                <p className="text-sm text-slate-400 mt-1">
                  {reviewData.pr_info.owner}/{reviewData.pr_info.repo} #{reviewData.pr_info.number}
                </p>
              </div>
              <button
                onClick={() => runVerification(reviewData.canonical_json)}
                disabled={isVerifying}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
              >
                {isVerifying ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                Verify Integrity
              </button>
            </div>

            <div className="space-y-4">
              <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
                <span className="text-slate-500 text-xs uppercase block mb-1">
                  Stored Review Hash
                </span>
                <p className="font-mono text-sm text-slate-300 break-all">
                  {reviewData.review_hash}
                </p>
              </div>

              {verificationData && (
                <div
                  className={`p-4 rounded-lg border ${
                    verificationData.verified
                      ? 'bg-green-500/10 border-green-500/20'
                      : 'bg-red-500/10 border-red-500/20'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-3">
                    {verificationData.verified ? (
                      <CheckCircle className="w-6 h-6 text-green-400" />
                    ) : (
                      <XCircle className="w-6 h-6 text-red-400" />
                    )}
                    <h4
                      className={`font-semibold text-lg ${
                        verificationData.verified ? 'text-green-400' : 'text-red-400'
                      }`}
                    >
                      {verificationData.verified
                        ? '✓ REVIEW VERIFIED'
                        : '✕ VERIFICATION FAILED'}
                    </h4>
                  </div>
                  <p className="text-sm text-slate-300 mb-3">
                    {verificationData.verified
                      ? 'The review content matches the cryptographic commitment stored in the database.'
                      : 'The review content does NOT match the stored commitment. The review may have been modified.'}
                  </p>
                  <div className="text-xs space-y-1">
                    <p className="break-all text-slate-400">
                      <span className="text-slate-500">Expected: </span>
                      {verificationData.expected_hash}
                    </p>
                    <p className="break-all text-slate-400">
                      <span className="text-slate-500">Computed: </span>
                      {verificationData.computed_hash}
                    </p>
                  </div>
                </div>
              )}

              {verifyError && <ErrorMessage message={verifyError.message} />}
            </div>
          </div>

          {/* On-chain verification */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            <h3 className="text-lg font-semibold text-white mb-4">
              On-Chain Verification (Sepolia)
            </h3>
            {isContractLoading ? (
              <div className="flex items-center gap-2 text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" /> Reading from contract...
              </div>
            ) : contractData && (contractData as { exists: boolean }).exists ? (
              <div className="space-y-4">
                <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
                  <span className="text-slate-500 text-xs uppercase block mb-1">
                    On-Chain Review Hash
                  </span>
                  <p className="font-mono text-sm text-slate-300 break-all">
                    {(contractData as { reviewHash: string }).reviewHash}
                  </p>
                </div>
                <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
                  <span className="text-slate-500 text-xs uppercase block mb-1">Reviewer</span>
                  <p className="font-mono text-sm text-slate-300 break-all">
                    {(contractData as { reviewer: string }).reviewer}
                  </p>
                </div>
                <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
                  <span className="text-slate-500 text-xs uppercase block mb-1">
                    Risk Score
                  </span>
                  <p className="text-sm text-slate-300">
                    {Number((contractData as unknown as { riskScore: number }).riskScore)} / 100
                  </p>
                </div>

                {reviewData && (
                  <div
                    className={`p-4 rounded-lg border ${
                      (contractData as { reviewHash: string }).reviewHash ===
                      reviewData.review_hash
                        ? 'bg-green-500/10 border-green-500/20 text-green-400'
                        : 'bg-red-500/10 border-red-500/20 text-red-400'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {(contractData as { reviewHash: string }).reviewHash ===
                      reviewData.review_hash ? (
                        <CheckCircle className="w-5 h-5" />
                      ) : (
                        <XCircle className="w-5 h-5" />
                      )}
                      <span className="font-medium">
                        {(contractData as { reviewHash: string }).reviewHash ===
                        reviewData.review_hash
                          ? '✓ On-chain hash matches the stored review hash. Full verification complete.'
                          : '✕ Mismatch between on-chain hash and stored review hash.'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-amber-400 bg-amber-500/10 p-4 rounded-lg border border-amber-500/20">
                This review has not been anchored on the blockchain yet, or the contract is not
                configured.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
