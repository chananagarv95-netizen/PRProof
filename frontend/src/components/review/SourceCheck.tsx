"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  checkDiffAgainstGitHub,
  type DiffCheckOutcome,
} from "@/lib/github";
import { Panel, Caveat } from "@/components/ui/Panel";
import { HashDisplay } from "@/components/ui/HashDisplay";
import {
  AlertTriangle,
  CheckCircle2,
  GitCompare,
  Info,
  Loader2,
  XCircle,
} from "lucide-react";

/**
 * The last link: does the committed diff hash match the pull request?
 *
 * Everything else in a verification is self-contained -- the bundle hashes to
 * the anchored commitment, and the attestation's fields describe this PR. But
 * the binding between the bundle and the *actual code* rests on the backend
 * having honestly recorded what it put in front of the models. This checks
 * that against GitHub directly, from the reader's browser, with no token and
 * without PRProof in the path.
 *
 * It is opt-in rather than automatic: it discloses which pull request is being
 * examined to a third party, and anonymous GitHub requests are limited to
 * sixty an hour. That is the reader's call to make, not this page's.
 */
export interface SourceBlock {
  repository: string;
  pull_request: number;
  base_commit: string;
  head_commit: string;
  diff_hash: string;
  analysis_scope?: {
    files_analyzed?: number;
    files_in_pr?: number;
    truncated?: boolean;
  };
}

export function SourceCheck({
  source,
  onOutcome,
}: {
  source: SourceBlock | null;
  /** Reports state upward so the verification stepper can show it. */
  onOutcome?: (state: {
    status: DiffCheckOutcome["status"] | "PENDING" | "ERROR" | null;
  }) => void;
}) {
  const [ran, setRan] = useState(false);
  const { mutate, data, error, isPending } = useMutation<
    DiffCheckOutcome,
    Error,
    SourceBlock
  >({
    mutationFn: checkDiffAgainstGitHub,
  });

  useEffect(() => {
    if (!onOutcome) return;
    onOutcome({
      status: isPending
        ? "PENDING"
        : error
          ? "ERROR"
          : data
            ? data.status
            : null,
    });
  }, [isPending, error, data, onOutcome]);

  const prUrl = source
    ? `https://github.com/${source.repository}/pull/${source.pull_request}`
    : null;

  return (
    <Panel
      title="Diff check against GitHub"
      subtitle="Optional. Re-derives the committed diff hash from the pull request itself, in this browser"
    >
      {!source ? (
        <p className="text-sm text-slate-500">
          Load or paste an evidence bundle with a source block to check it
          against the repository.
        </p>
      ) : (
        <>
          <p className="text-sm text-slate-400 mb-4 leading-relaxed">
            The steps above prove the bundle is the one that was anchored. They
            do not prove the diff it describes is the diff in{" "}
            <a
              href={prUrl!}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-400 hover:text-sky-300"
            >
              {source.repository}#{source.pull_request}
            </a>
            . This fetches that pull request from api.github.com in your browser
            and recomputes <code className="font-mono text-xs">diff_hash</code>{" "}
            with the documented normalization.
          </p>

          {!ran && (
            <button
              onClick={() => {
                setRan(true);
                mutate(source);
              }}
              className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-100 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              <GitCompare className="w-4 h-4" />
              Fetch the diff from GitHub and recompute
            </button>
          )}

          {isPending && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Reading the pull
              request from GitHub…
            </div>
          )}

          {error && (
            <Outcome
              tone="warn"
              icon={<AlertTriangle className="w-5 h-5" />}
              title="Could not check the diff"
              detail={`${error.message} This is a failure to look, not a verification result.`}
            />
          )}

          {data && <Result outcome={data} expected={source.diff_hash} />}

          <div className="mt-5">
            <Caveat>
              A match means the models were shown this repository&apos;s diff for
              this commit range. It still says nothing about whether their
              review of it was any good.
            </Caveat>
          </div>
        </>
      )}
    </Panel>
  );
}

function Result({
  outcome,
  expected,
}: {
  outcome: DiffCheckOutcome;
  expected: string;
}) {
  switch (outcome.status) {
    case "MATCH":
      return (
        <div className="space-y-3">
          <Outcome
            tone="good"
            icon={<CheckCircle2 className="w-5 h-5" />}
            title="The reviewed diff is the diff in this pull request"
            detail={`${outcome.fileCount === 1 ? "The single changed file was" : `All ${outcome.fileCount} changed files were`} fetched from GitHub and normalized here. The hash they produce is the one the bundle commits to, so the reviewers were shown this code — not a description of it.`}
          />
          <HashDisplay label="Recomputed diff hash" value={outcome.diffHash} truncate={false} />
        </div>
      );
    case "MISMATCH":
      return (
        <div className="space-y-3">
          <Outcome
            tone="bad"
            icon={<XCircle className="w-5 h-5" />}
            title="The diff does not match what the bundle commits to"
            detail="GitHub's diff for this pull request hashes to a different value. Either the bundle does not describe this pull request, or the pull request's contents have changed under the same head commit — which should not happen."
          />
          <HashDisplay label="Recomputed" value={outcome.diffHash} truncate={false} />
          <HashDisplay label="Committed" value={expected} truncate={false} />
        </div>
      );
    case "HEAD_MOVED":
      return (
        <Outcome
          tone="warn"
          icon={<Info className="w-5 h-5" />}
          title="The pull request has moved on since this review"
          detail={`The review covers ${outcome.reviewedHead.slice(0, 12)}…, and the pull request now points at ${outcome.currentHead.slice(0, 12)}…. That is ordinary — someone pushed — and it is not evidence of tampering. The diff for the reviewed commit cannot be read back from the pull request's current state.`}
        />
      );
    case "SCOPE_TRUNCATED":
      return (
        <Outcome
          tone="warn"
          icon={<Info className="w-5 h-5" />}
          title="This review analyzed part of the pull request"
          detail={`${outcome.analyzed} of ${outcome.total} changed files were placed in front of the models. The subset was chosen by a character budget on the server, so it cannot be reconstructed from the file list alone. The bundle records the truncation rather than hiding it — but this particular check cannot be completed for it.`}
        />
      );
    case "UNAVAILABLE":
      return (
        <Outcome
          tone="warn"
          icon={<AlertTriangle className="w-5 h-5" />}
          title="Could not check the diff"
          detail={outcome.reason}
        />
      );
  }
}

function Outcome({
  tone,
  icon,
  title,
  detail,
}: {
  tone: "good" | "bad" | "warn";
  icon: React.ReactNode;
  title: string;
  detail: string;
}) {
  const tones = {
    good: "text-emerald-400 bg-emerald-500/5 border-emerald-500/25",
    bad: "text-red-400 bg-red-500/5 border-red-500/25",
    warn: "text-amber-400 bg-amber-500/5 border-amber-500/25",
  };
  return (
    <div className={`flex items-start gap-3 border rounded-lg px-4 py-3 ${tones[tone]}`}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div>
        <div className="font-semibold text-sm tracking-tight">{title}</div>
        <p className="text-slate-400 text-sm mt-1 leading-relaxed">{detail}</p>
      </div>
    </div>
  );
}
