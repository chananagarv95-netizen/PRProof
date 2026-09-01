import { Finding } from '@/types';
import { RiskBadge } from './RiskBadge';
import { ChevronDown, FileText } from 'lucide-react';

export function FindingsPanel({ findings }: { findings: Finding[] }) {
  if (!findings || findings.length === 0) {
    return (
      <div className="p-8 text-center text-slate-400 bg-slate-900 border border-slate-800 rounded-xl">
        No issues found. Great job!
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-white mb-4">Findings</h3>
      {findings.map((finding, idx) => (
        <div key={idx} className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden">
          <div className="p-4 flex items-start justify-between bg-slate-800/30">
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-2">
                <RiskBadge level={finding.severity} type="severity" />
                <span className="text-xs font-medium text-slate-500 bg-slate-800 px-2 py-1 rounded">
                  {finding.category}
                </span>
              </div>
              <h4 className="text-white font-medium">{finding.title}</h4>
              <div className="flex items-center gap-2 mt-2 text-xs text-slate-400 font-mono">
                <FileText className="w-3.5 h-3.5" />
                {finding.file} {finding.line ? `:${finding.line}` : ''}
              </div>
            </div>
          </div>
          <div className="p-4 border-t border-slate-800/50 space-y-3">
            <div>
              <p className="text-sm text-slate-300 leading-relaxed">{finding.description}</p>
            </div>
            <div className="bg-sky-900/10 border border-sky-500/20 rounded p-3">
              <span className="text-xs font-semibold text-sky-400 uppercase tracking-wider block mb-1">Recommendation</span>
              <p className="text-sm text-slate-300">{finding.recommendation}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
