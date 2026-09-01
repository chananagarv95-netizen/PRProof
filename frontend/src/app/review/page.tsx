'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { PRInput } from '@/components/review/PRInput';
import { PRDetails } from '@/components/review/PRDetails';
import { ReviewDisplay } from '@/components/review/ReviewDisplay';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { ErrorMessage } from '@/components/ui/ErrorMessage';
import { fetchPR, submitReview } from '@/lib/api';
import { PRInfo, ReviewResponse } from '@/types';
import { Bot } from 'lucide-react';

export default function ReviewPage() {
  const [prUrl, setPrUrl] = useState<string>('');

  const {
    mutate: doFetchPR,
    data: prInfo,
    isPending: isFetchingPR,
    error: prError,
    reset: resetPR,
  } = useMutation<PRInfo, Error, string>({
    mutationFn: (url) => fetchPR(url),
  });

  const handleFetch = (url: string) => {
    setPrUrl(url);
    resetReview();
    doFetchPR(url);
  };

  const {
    mutate: runReview,
    data: reviewData,
    isPending: isReviewing,
    error: reviewError,
    reset: resetReview,
  } = useMutation<ReviewResponse, Error, string>({
    mutationFn: (url) => submitReview(url),
  });

  return (
    <div className="container mx-auto px-4 py-12 max-w-6xl">
      <div className="text-center mb-12">
        <h1 className="text-3xl font-bold text-white mb-4">Run a New Review</h1>
        <p className="text-slate-400">
          Enter a GitHub Pull Request URL to analyze and anchor on-chain.
        </p>
      </div>

      <PRInput onFetch={handleFetch} isFetching={isFetchingPR} />

      {prError && (
        <div className="max-w-3xl mx-auto mb-8">
          <ErrorMessage title="Failed to fetch PR" message={prError.message} />
        </div>
      )}

      {prInfo && !reviewData && !isReviewing && (
        <div className="max-w-3xl mx-auto space-y-6">
          <PRDetails pr={prInfo} />
          <button
            onClick={() => runReview(prUrl)}
            className="w-full bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-600 hover:to-indigo-600 text-white font-semibold py-4 rounded-xl shadow-lg shadow-sky-500/20 transition-all flex items-center justify-center gap-2"
          >
            <Bot className="w-5 h-5" /> Run AI Review
          </button>
          {reviewError && (
            <ErrorMessage title="Analysis Failed" message={reviewError.message} />
          )}
        </div>
      )}

      {isReviewing && (
        <div className="max-w-3xl mx-auto bg-slate-900 border border-slate-800 rounded-xl p-12">
          <LoadingSpinner message="Analyzing code with AI — this may take 30-60 seconds..." />
        </div>
      )}

      {reviewData && <ReviewDisplay review={reviewData} />}
    </div>
  );
}
