"use client";

import { useMemo, useState } from "react";
import { Diff, Hunk, parseDiff, type FileData } from "react-diff-view";
import type { PRFile } from "@/types";
import { Panel } from "@/components/ui/Panel";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  ChevronRight,
  Columns2,
  FileCode2,
  FileQuestion,
  Rows3,
} from "lucide-react";

type ViewType = "split" | "unified";

const STATUS_TONE: Record<string, string> = {
  added: "text-emerald-400 border-emerald-500/25 bg-emerald-500/10",
  removed: "text-red-400 border-red-500/25 bg-red-500/10",
  deleted: "text-red-400 border-red-500/25 bg-red-500/10",
  renamed: "text-sky-400 border-sky-500/25 bg-sky-500/10",
  modified: "text-slate-400 border-slate-700 bg-slate-800/60",
};

type ParsedPatch = {
  file: FileData;
  error: null;
};

type FailedPatch = {
  file: null;
  error: string;
};

type PatchResult = ParsedPatch | FailedPatch;

/**
 * GitHub's `patch` field starts at the first hunk and omits file headers.
 * These headers are display-only; the original patch remains untouched for
 * review input, hashing, and evidence.
 */
function renderPatch(file: PRFile): PatchResult {
  if (!file.patch?.trim()) {
    return {
      file: null,
      error:
        file.status === "renamed"
          ? "GitHub did not provide a renderable patch for this rename."
          : "GitHub did not provide a renderable patch for this file.",
    };
  }

  const oldPath =
    file.status === "added"
      ? "/dev/null"
      : `a/${file.previous_filename ?? file.filename}`;
  const newPath =
    file.status === "deleted" ? "/dev/null" : `b/${file.filename}`;
  const modeLine =
    file.status === "added"
      ? "new file mode 100644\n"
      : file.status === "deleted"
        ? "deleted file mode 100644\n"
        : "";
  const header =
    `diff --git ${oldPath} ${newPath}\n` +
    modeLine +
    `--- ${oldPath}\n+++ ${newPath}\n`;

  try {
    const parsed = parseDiff(`${header}${file.patch.trimEnd()}`);
    if (parsed.length !== 1 || parsed[0].hunks.length === 0) {
      return {
        file: null,
        error: "The patch did not contain a readable unified diff hunk.",
      };
    }
    return { file: parsed[0], error: null };
  } catch (error) {
    return {
      file: null,
      error:
        error instanceof Error
          ? `The patch could not be parsed: ${error.message}`
          : "The patch could not be parsed.",
    };
  }
}

function FileSummary({ file }: { file: PRFile }) {
  return (
    <div className="flex items-center gap-3 min-w-0 flex-1">
      <FileCode2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
      <span className="font-mono text-[13px] text-slate-200 truncate">
        {file.filename}
      </span>
      {file.previous_filename && file.previous_filename !== file.filename && (
        <span className="hidden lg:inline text-[11px] text-slate-600 font-mono truncate shrink">
          ← {file.previous_filename}
        </span>
      )}
      <span
        className={cn(
          "px-1.5 py-0.5 rounded text-[10px] uppercase tracking-[0.1em] border shrink-0 hidden sm:inline",
          STATUS_TONE[file.status] ?? STATUS_TONE.modified
        )}
      >
        {file.status}
      </span>
      <span className="inline-flex items-center gap-2 text-[11px] tabular-nums ml-auto shrink-0 font-mono">
        <span className="text-emerald-400">+{file.additions}</span>
        <span className="text-red-400">−{file.deletions}</span>
      </span>
    </div>
  );
}

function PatchFallback({ file, error }: { file: PRFile; error: string }) {
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2 text-sm text-amber-400">
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
        <span>{error} This does not affect the review or its evidence.</span>
      </div>
      {file.patch && (
        <pre className="max-h-72 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 text-[11px] leading-relaxed text-slate-400 font-mono whitespace-pre-wrap break-all">
          {file.patch}
        </pre>
      )}
    </div>
  );
}

function PatchFile({
  file,
  viewType,
  defaultOpen,
}: {
  file: PRFile;
  viewType: ViewType;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const result = useMemo(() => renderPatch(file), [file]);

  return (
    <article className="border border-slate-800/80 rounded-lg overflow-hidden bg-slate-950/40">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="w-full px-3.5 py-2.5 text-left bg-slate-900/50 hover:bg-slate-900 transition-colors"
        aria-expanded={open}
      >
        <div className="flex items-center gap-2.5">
          <ChevronRight
            className={cn(
              "w-3.5 h-3.5 text-slate-600 shrink-0 transition-transform",
              open && "rotate-90"
            )}
          />
          <FileSummary file={file} />
        </div>
      </button>

      {open && (
        <div className="border-t border-slate-800/80 overflow-x-auto">
          {result.file ? (
            <Diff
              diffType={result.file.type}
              hunks={result.file.hunks}
              viewType={viewType}
              gutterType="default"
              className="prproof-diff"
            >
              {(hunks) =>
                hunks.map((hunk) => <Hunk key={hunk.content} hunk={hunk} />)
              }
            </Diff>
          ) : (
            <div className="p-4">
              <PatchFallback file={file} error={result.error} />
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export function DiffViewer({
  files,
  truncated,
  omittedReason,
}: {
  files: PRFile[];
  truncated: boolean;
  omittedReason: string | null;
}) {
  const [viewType, setViewType] = useState<ViewType>("split");

  const renderableFiles = files.filter((file) => file.patch !== null);
  const unavailableFiles = files.length - renderableFiles.length;
  const additions = files.reduce((sum, f) => sum + f.additions, 0);
  const deletions = files.reduce((sum, f) => sum + f.deletions, 0);
  // Everything is expanded for a small change and collapsed for a large one:
  // a reader scanning eight files wants the list, not eight open diffs.
  const defaultOpen = renderableFiles.length <= 4;

  return (
    <Panel
      title="Reviewed files"
      subtitle="Display-only rendering of the GitHub patches placed in front of the reviewers"
      right={
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-500">
            <span className="text-emerald-400">+{additions}</span>{" "}
            <span className="text-red-400">−{deletions}</span>{" "}
            <span className="text-slate-600">
              · {files.length} file{files.length === 1 ? "" : "s"}
            </span>
          </span>
          {renderableFiles.length > 0 && (
            <div className="flex items-center gap-0.5 rounded-lg border border-slate-800 bg-slate-950/60 p-0.5">
              <ViewToggle
                active={viewType === "split"}
                onClick={() => setViewType("split")}
                icon={<Columns2 className="w-3 h-3" />}
                label="Split"
              />
              <ViewToggle
                active={viewType === "unified"}
                onClick={() => setViewType("unified")}
                icon={<Rows3 className="w-3 h-3" />}
                label="Unified"
              />
            </div>
          )}
        </div>
      }
    >
      {files.length === 0 ? (
        <EmptyState
          icon={<FileQuestion className="w-5 h-5" />}
          title="No changed files were returned"
          detail="GitHub reported no file changes for this pull request."
          compact
        />
      ) : (
        <div className="space-y-2.5">
          {truncated && (
            <div className="flex items-start gap-2 text-[13px] text-amber-400 bg-amber-500/[0.06] border border-amber-500/25 rounded-lg px-4 py-3">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span className="leading-relaxed">
                This is a partial view of the pull request.{" "}
                {omittedReason ?? "Some changed files or patch content were omitted."}{" "}
                The evidence records the same truncation rather than hiding it.
              </span>
            </div>
          )}

          {renderableFiles.map((file) => (
            <PatchFile
              key={`${file.filename}:${file.previous_filename ?? ""}`}
              file={file}
              viewType={viewType}
              defaultOpen={defaultOpen}
            />
          ))}

          {unavailableFiles > 0 && (
            <div className="flex items-start gap-2 text-[11px] text-slate-500 border border-slate-800/80 rounded-lg px-4 py-3">
              <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0 text-amber-400" />
              <span className="leading-relaxed">
                {unavailableFiles} file
                {unavailableFiles === 1 ? " has" : "s have"} no GitHub patch
                (usually binary or unavailable content), so it cannot be rendered
                here. Its presence is still committed to by the source
                fingerprint.
              </span>
            </div>
          )}

          <p className="text-[11px] text-slate-600 leading-relaxed pt-1">
            Split view and file headers are presentation-only. The original
            GitHub patch data remains the source of the review, the fingerprint,
            and the evidence commitments.
          </p>
        </div>
      )}
    </Panel>
  );
}

function ViewToggle({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] transition-colors",
        active ? "bg-slate-800 text-slate-100" : "text-slate-500 hover:text-slate-300"
      )}
    >
      {icon}
      {label}
    </button>
  );
}
