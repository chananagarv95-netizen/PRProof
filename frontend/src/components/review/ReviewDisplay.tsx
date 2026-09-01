import { ReviewResponse } from '@/types';
import { RiskBadge } from './RiskBadge';
import { FindingsPanel } from './FindingsPanel';
import { BlockchainProof } from './BlockchainProof';
import { CheckCircle2, AlertTriangle, FileCode2 } from 'lucide-react';

export function ReviewDisplay({ review }: { review: ReviewResponse }) {
  const result = review.review;

  return (
    <div className="mt-8 space-y-6 max-w-6xl mx-auto">
      <div className="grid md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold text-white">Review Summary</h3>
              <RiskBadge level={result.risk_level} />
            </div>
            <p className="text-slate-300 leading-relaxed mb-6">
              {result.summary}
            </p>
            <div className="flex items-center gap-4 text-sm">
              <div className="bg-slate-950 px-4 py-2 rounded-lg border border-slate-800">
                <span className="text-slate-500 block mb-1">Risk Score</span>
                <span className="text-lg font-semibold text-white">{result.risk_score}/100</span>
              </div>
              <div className="bg-slate-950 px-4 py-2 rounded-lg border border-slate-800">
                <span className="text-slate-500 block mb-1">Files Analyzed</span>
                <span className="text-lg font-semibold text-white">{result.files_analyzed}</span>
              </div>
              <div className="bg-slate-950 px-4 py-2 rounded-lg border border-slate-800">
                <span className="text-slate-500 block mb-1">Findings</span>
                <span className="text-lg font-semibold text-white">{result.findings.length}</span>
              </div>
            </div>
          </div>

          <FindingsPanel findings={result.findings} />
        </div>

        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Test Assessment</h3>
            <div className="flex items-center gap-3 mb-2">
              {result.test_assessment.status === 'PASS' ? (
                <CheckCircle2 className="w-6 h-6 text-green-400" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-yellow-400" />
              )}
              <span className="text-slate-300 text-sm font-medium">
                {result.test_assessment.status}
              </span>
            </div>
            <p className="text-slate-400 text-sm">
              {result.test_assessment.reason}
            </p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            <h3 className="text-lg font-semibold text-white mb-4">AI Provider</h3>
            <div className="flex items-center gap-3">
              <FileCode2 className="w-5 h-5 text-sky-400" />
              <div>
                <p className="text-slate-300 text-sm font-medium">{result.provider}</p>
                <p className="text-slate-500 text-xs font-mono">{result.model_used}</p>
              </div>
            </div>
          </div>

          <BlockchainProof review={review} />
        </div>
      </div>
    </div>
  );
}
