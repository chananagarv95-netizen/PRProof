import type { PRInfo } from "@/types";
import { cn } from "@/lib/utils";
import { ExternalLink, GitPullRequest } from "lucide-react";

/**
 * The header of a review: which change, at which revision.
 *
 * The base and head SHAs are given the same weight as the title, because they
 * are what the evidence actually binds to. A review of "PR #412" means nothing
 * without them -- the branch moves, the commitment does not.
 */
export function PRDetails({ pr, compact }: { pr: PRInfo; compact?: boolean }) {
  const state = pr.state.toLowerCase();
  const stateTone =
    state === "open"
      ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
      : state === "closed"
        ? "text-red-400 border-red-500/30 bg-red-500/10"
        : "text-slate-400 border-slate-700 bg-slate-800/60";

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/40 overflow-hidden">
      <div className="px-5 py-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1.5 text-xs text-slate-500 font-mono min-w-0">
              <GitPullRequest className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate">
                {pr.owner}/{pr.repo}
              </span>
              <span className="text-slate-700">·</span>
              <a
                href={pr.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-sky-400 transition-colors shrink-0"
              >
                #{pr.number}
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-50 tracking-tight leading-snug break-words">
              {pr.title}
            </h2>
          </div>
          <span
            className={cn(
              "px-2 py-1 rounded-md text-[11px] font-medium uppercase tracking-[0.1em] border shrink-0",
              stateTone
            )}
          >
            {pr.state}
          </span>
        </div>

        {pr.description && !compact && (
          <p className="text-[13px] text-slate-400 mt-3 line-clamp-2 leading-relaxed">
            {pr.description}
          </p>
        )}
      </div>

      <dl className="grid grid-cols-2 md:grid-cols-4 gap-px bg-slate-800/60 border-t border-slate-800/60 text-xs">
        <Cell label="Author" value={pr.author} />
        <Cell
          label="Branch"
          value={
            <span className="font-mono">
              {pr.base_branch} <span className="text-slate-600">←</span>{" "}
              {pr.head_branch}
            </span>
          }
        />
        <Cell
          label="Changes"
          value={
            <span className="tabular-nums">
              <span className="text-emerald-400">+{pr.additions}</span>{" "}
              <span className="text-red-400">−{pr.deletions}</span>{" "}
              <span className="text-slate-500">
                · {pr.changed_files} file{pr.changed_files === 1 ? "" : "s"}
              </span>
            </span>
          }
        />
        <Cell
          label="Opened"
          value={new Date(pr.created_at).toLocaleDateString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
          })}
        />
      </dl>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-5 py-2.5 border-t border-slate-800/60 bg-slate-950/40 font-mono text-[11px] min-w-0">
        <span className="text-[10px] uppercase tracking-[0.12em] text-slate-500 font-sans shrink-0">
          Reviewed range
        </span>
        <span className="text-slate-400 truncate">{pr.base_sha.slice(0, 12)}</span>
        <span className="text-slate-600 shrink-0">→</span>
        <span className="text-slate-300 truncate">{pr.head_sha.slice(0, 12)}</span>
      </div>
    </section>
  );
}

function Cell({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="bg-slate-900/40 px-5 py-3 min-w-0">
      <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-500 mb-1">
        {label}
      </dt>
      <dd className="text-slate-200 truncate">{value}</dd>
    </div>
  );
}
