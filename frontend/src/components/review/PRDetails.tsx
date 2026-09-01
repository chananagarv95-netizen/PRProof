import { PRInfo } from '@/types';
import { GitPullRequest, Clock, User, FileCode2, GitBranch, Plus, Minus } from 'lucide-react';

export function PRDetails({ pr }: { pr: PRInfo }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
      <div className="flex items-start justify-between mb-4">
        <div>
          <h2 className="text-xl font-semibold text-white flex items-center gap-2">
            <GitPullRequest className="w-5 h-5 text-sky-400" />
            {pr.title} <span className="text-slate-500">#{pr.number}</span>
          </h2>
          <p className="text-slate-400 mt-1">
            {pr.owner}/{pr.repo}
          </p>
        </div>
        <span className="px-3 py-1 bg-slate-800 text-slate-300 text-sm rounded-full capitalize">
          {pr.state}
        </span>
      </div>

      {pr.description && (
        <p className="text-slate-400 text-sm mt-2 mb-4 line-clamp-3">
          {pr.description}
        </p>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-800">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <User className="w-4 h-4" />
          <span>{pr.author}</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Clock className="w-4 h-4" />
          <span>{new Date(pr.created_at).toLocaleDateString()}</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <FileCode2 className="w-4 h-4" />
          <span>{pr.changed_files} files</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <GitBranch className="w-4 h-4" />
          <span>{pr.head_branch}</span>
        </div>
      </div>
      <div className="flex items-center gap-4 mt-3 text-xs">
        <span className="text-green-400 flex items-center gap-1"><Plus className="w-3 h-3" /> {pr.additions}</span>
        <span className="text-red-400 flex items-center gap-1"><Minus className="w-3 h-3" /> {pr.deletions}</span>
        <span className="text-slate-500">{pr.commits} commit{pr.commits !== 1 ? 's' : ''}</span>
      </div>
    </div>
  );
}
