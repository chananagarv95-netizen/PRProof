"use client";

import { Suspense, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { canonicalHash, CanonicalizationError, toBytes32 } from "@/lib/canonical";
import { deriveFromBundle, type DerivedCommitments } from "@/lib/commitments";
import { getReview } from "@/lib/api";
import {
  useAttestationExists,
  useAttestations,
  useAttestationsByEvidence,
  useVerifyEvidence,
} from "@/hooks/useContract";
import { CHAIN_NAME, CONTRACT_ADDRESS } from "@/lib/contract";
import { Panel, Caveat } from "@/components/ui/Panel";
import { PageShell } from "@/components/ui/Page";
import { HashDisplay } from "@/components/ui/HashDisplay";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import {
  StatusIcon,
  StatusPill,
  Verdict,
  type Tone,
} from "@/components/ui/Status";
import {
  AttestationCheck,
  attestationMatches,
} from "@/components/review/AttestationCheck";
import { SourceCheck, type SourceBlock } from "@/components/review/SourceCheck";
import { TamperPanel } from "@/components/verify/TamperPanel";
import { ProvenanceChain } from "@/components/verify/ProvenanceChain";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import type { DiffCheckOutcome } from "@/lib/github";

/** RPC errors arrive as multi-paragraph essays; the first line is the fact. */
function firstLine(message: string): string {
  return message.split("\n")[0].trim().slice(0, 160);
}

/**
 * Independent verification.
 *
 * Everything decisive happens in the browser. The evidence is canonicalized
 * and hashed here; the commitments an attestation stores are recomputed here
 * from the same bundle; and the chain is read through the user's own RPC
 * endpoint. The API's opinion about whether a bundle is valid is never
 * consulted -- a `verified: true` field from a server would prove nothing.
 *
 * Critically, the chain is searched by *evidence hash*, not by attestation id.
 * An attestation id is derived from a review id that only the PRProof backend
 * holds, so keying the search on it would make verification depend on this
 * server being reachable and honest. Searching by a hash the browser computed
 * itself means someone handed nothing but an evidence.json file can complete
 * the entire check with the API switched off.
 */
function VerifyInner() {
  const params = useSearchParams();
  const [reviewId, setReviewId] = useState(params.get("review") ?? "");

  // The id actually being loaded, as opposed to what is typed in the box.
  const [loadId, setLoadId] = useState(params.get("review") ?? "");

  /**
   * Fetch a stored bundle by id.
   *
   * The only thing the API is used for on this page, and only as a
   * convenience: it saves pasting a file. Nothing it returns is trusted --
   * the hash, the commitments and the chain comparison are all recomputed
   * below from the bundle text itself.
   */
  const {
    data: loadedReview,
    error: loadError,
    isFetching: loading,
  } = useQuery({
    queryKey: ["review", loadId],
    enabled: loadId.trim().length > 0,
    retry: false,
    queryFn: () => getReview(loadId.trim()),
  });

  /**
   * The editable bundle text.
   *
   * Held as an edit *scoped to the review it was made against*, so loading a
   * different review discards a stale edit instead of hashing one review's
   * text against another's anchored hash. Pretty-printed for editing; the hash
   * always comes from re-parsing this text, never from the loaded object.
   */
  const [edit, setEdit] = useState<{ forId: string; text: string } | null>(null);
  const loadedText = loadedReview
    ? JSON.stringify(loadedReview.evidence, null, 2)
    : "";
  const evidenceText = edit?.forId === loadId ? edit.text : loadedText;
  const setEvidenceText = (text: string) => setEdit({ forId: loadId, text });

  const originalHash = loadedReview?.evidence_hash ?? null;
  const anchoredId =
    (loadedReview?.onchain.attestation_id as `0x${string}` | undefined) ?? null;

  /**
   * Hash the document and recompute its on-chain commitments, in this browser.
   *
   * Keyed on the evidence text itself, so editing a single character discards
   * the previous result rather than showing it against the edited document --
   * which is what keeps the tamper demonstration honest. Nothing here is
   * cached across texts and nothing is supplied by the API.
   */
  type Analysis = {
    text: string;
    hash: string | null;
    derivedCommitments: DerivedCommitments | null;
    derivationError: string | null;
    source: SourceBlock | null;
    bundle: Record<string, unknown> | null;
    error: Error | null;
  };

  const [analysis, setAnalysis] = useState<Analysis | null>(null);

  useEffect(() => {
    const text = evidenceText;
    // Nothing to hash. The previous result is left in state rather than
    // cleared synchronously: `current` below only accepts a result whose text
    // is the text on screen, so a stale one can never be displayed.
    if (!text.trim()) return;

    let cancelled = false;
    (async () => {
      let result: Analysis;
      try {
        const parsed = JSON.parse(text);
        const hash = await canonicalHash(parsed);
        // A document can hash perfectly well and still not be an evidence
        // bundle. That is reported separately: the hash is still a real result.
        let derivedCommitments: DerivedCommitments | null = null;
        let derivationError: string | null = null;
        try {
          derivedCommitments = await deriveFromBundle(parsed, hash);
        } catch (e) {
          derivationError = (e as Error).message;
        }
        result = {
          text,
          hash,
          derivedCommitments,
          derivationError,
          // The source block and the whole parsed bundle are carried out so
          // step 5, the provenance chain and the tamper diff all read the
          // document currently in the textarea -- the one that was hashed
          // just above, never the one that was loaded.
          source: (parsed?.source ?? null) as SourceBlock | null,
          bundle:
            parsed && typeof parsed === "object"
              ? (parsed as Record<string, unknown>)
              : null,
          error: null,
        };
      } catch (e) {
        result = {
          text,
          hash: null,
          derivedCommitments: null,
          derivationError: null,
          source: null,
          bundle: null,
          error: e as Error,
        };
      }
      if (!cancelled) setAnalysis(result);
    })();

    return () => {
      cancelled = true;
    };
  }, [evidenceText]);

  /**
   * A result is only shown against the text it was computed from.
   *
   * The effect above cannot apply a stale result, but it can still be in
   * flight, and during that window the previous result belongs to different
   * text. Gating on this is what stops the page claiming anything about a
   * document it has not hashed yet -- which matters most in exactly the moment
   * the tamper test creates.
   */
  const hasEvidenceText = evidenceText.trim().length > 0;
  const current =
    hasEvidenceText && analysis && analysis.text === evidenceText ? analysis : null;
  const analysisRunning = hasEvidenceText && current === null;
  const analysisError = current?.error ?? null;

  const computedHash = current?.hash ?? null;
  const parsedSource = current?.source ?? null;
  const parsedDocument = current?.bundle ?? null;
  const derived = current?.derivedCommitments ?? null;
  const deriveError = current?.derivationError ?? null;
  const hashError = analysisError
    ? analysisError instanceof CanonicalizationError
      ? analysisError.message
      : `Not valid JSON: ${analysisError.message}`
    : null;

  let hashBytes32: `0x${string}` | undefined;
  try {
    hashBytes32 = computedHash ? toBytes32(computedHash) : undefined;
  } catch {
    hashBytes32 = undefined;
  }

  // The server-independent lookup: which attestations commit to this exact
  // document? Works from a pasted bundle alone.
  const {
    data: idsByEvidence,
    isLoading: lookupLoading,
    error: lookupError,
  } = useAttestationsByEvidence(hashBytes32);
  const {
    attestations,
    isLoading: recordsLoading,
    error: recordsError,
  } = useAttestations(idsByEvidence as readonly `0x${string}`[] | undefined);

  /**
   * A chain that could not be read is not a chain that says "no".
   *
   * An RPC timeout, a rate limit, a wrong endpoint -- each leaves this page
   * with no answer, and rendering that as "not anchored" would be the one kind
   * of false statement this product exists to avoid. It is reported as what it
   * is: a failed read, with nothing concluded from it.
   */
  const chainError = (lookupError ?? recordsError) as Error | null;
  // Ids came back but the records did not: the same failure, one step later.
  const recordsMissing =
    !recordsLoading &&
    idsByEvidence !== undefined &&
    idsByEvidence.length > 0 &&
    attestations === undefined;

  // Only consulted when the by-evidence lookup came back empty, to tell "never
  // anchored" apart from "anchored, but this document is not what was anchored".
  const needsIdFallback =
    Boolean(anchoredId) && idsByEvidence !== undefined && idsByEvidence.length === 0;
  const { data: idExists } = useAttestationExists(
    needsIdFallback ? anchoredId! : undefined
  );
  const { data: idCommitsToThis } = useVerifyEvidence(
    needsIdFallback ? anchoredId! : undefined,
    needsIdFallback ? hashBytes32 : undefined
  );

  const matchesOriginal =
    originalHash !== null && computedHash !== null
      ? computedHash === originalHash
      : null;

  const fullyVerified =
    derived !== null &&
    attestations !== undefined &&
    attestations.some((a) => attestationMatches(a.attestation, derived));

  /**
   * The attestation the provenance chain describes.
   *
   * When several attestations commit to the same evidence -- which is allowed,
   * and happens when a second wallet anchors the same bundle -- the one that
   * matches every field is the one worth showing. Falling back to the first
   * keeps the chain populated when none fully match, so the reader can see
   * *which* field disagrees rather than an empty section.
   */
  const matchingEntry =
    (derived && attestations?.find((a) => attestationMatches(a.attestation, derived))) ||
    attestations?.[0] ||
    null;
  const matchingAttestation = matchingEntry?.attestation ?? null;
  const matchingAttestationId = matchingEntry?.id ?? null;

  const chainRowState: "ok" | "pending" | "unreadable" | "absent" | "unconfigured" =
    !CONTRACT_ADDRESS
      ? "unconfigured"
      : lookupLoading || recordsLoading
        ? "pending"
        : chainError || recordsMissing
          ? "unreadable"
          : attestations && attestations.length > 0
            ? "ok"
            : "absent";

  /**
   * Step 5 reports its own state upward, because it is the only step the
   * reader has to start by hand: it talks to GitHub, which discloses which
   * pull request is being examined and is rate limited without a token.
   */
  const [sourceStatus, setSourceStatus] = useState<{
    status: DiffCheckOutcome["status"] | "PENDING" | "ERROR" | null;
  }>({ status: null });

  // ------------------------------------------------------------------ steps
  //
  // Each step reports one of four things and never blurs them together: it
  // passed, it failed, it could not be attempted, or it has not run. "Could
  // not be attempted" is the one that matters most -- an unreachable RPC
  // endpoint is not evidence that a document was never anchored.

  const hasText = evidenceText.trim().length > 0;

  const step1: StepState = !hasText
    ? { tone: "idle", label: "Not run", detail: "Load a review or paste an evidence bundle." }
    : hashError
      ? { tone: "bad", label: "Unreadable", detail: hashError }
      : { tone: "good", label: "Loaded", detail: loadedReview
          ? `Loaded by review id from the API, then re-parsed here. Nothing it returned is trusted.`
          : "Parsed in this browser." };

  const step2: StepState = !computedHash
    ? analysisRunning
      ? { tone: "pending", label: "Hashing", detail: "Canonicalizing and hashing the document in this browser." }
      : { tone: "idle", label: "Not run", detail: "Needs a readable bundle." }
    : matchesOriginal === false
      ? { tone: "bad", label: "Mismatch", detail: "This document does not hash to the value recorded for the review it was loaded from." }
      : matchesOriginal === true
        ? { tone: "good", label: "Matches", detail: "Byte-for-byte the document that was hashed." }
        : { tone: "good", label: "Computed", detail: "Hashed here. There is no local record to compare it against, so step 3 does the comparing." };

  const step3: StepState = !CONTRACT_ADDRESS
    ? { tone: "warn", label: "Not configured", detail: `No registry address is set, so there is nothing to compare against on ${CHAIN_NAME}.` }
    : !hashBytes32
      ? analysisRunning
        ? { tone: "pending", label: "Waiting", detail: "Waiting for the hash from step 2." }
        : { tone: "idle", label: "Not run", detail: "Needs a hash from step 2." }
      : deriveError
        ? { tone: "warn", label: "Not a bundle", detail: `This document hashes, but its commitments cannot be recomputed: ${deriveError}` }
        : lookupLoading || recordsLoading
          ? { tone: "pending", label: "Searching", detail: `Reading ${CHAIN_NAME} through your RPC endpoint.` }
          : chainError || recordsMissing
            ? {
                tone: "warn",
                label: "Unreadable",
                detail:
                  `${CHAIN_NAME} could not be reached through the configured RPC endpoint, so this document is neither confirmed nor denied. This is a connection failure, not a verification result.` +
                  (chainError ? ` (${firstLine(chainError.message)})` : ""),
              }
            : attestations && attestations.length > 0
              ? { tone: "good", label: "Found", detail: `${attestations.length} attestation${attestations.length === 1 ? "" : "s"} commit to this exact document.` }
              : needsIdFallback && idExists === true && idCommitsToThis === false
                ? { tone: "bad", label: "Different hash", detail: "An attestation exists for the review this bundle came from, but it commits to a different hash." }
                : { tone: "warn", label: "Not anchored", detail: "No attestation commits to this document." };

  const step4: StepState = !derived || attestations === undefined || attestations.length === 0
    ? { tone: "idle", label: "Not run", detail: "Needs an attestation from step 3." }
    : fullyVerified
      ? { tone: "good", label: "All match", detail: "Repository, pull request, commit range, risk, reviewer count, consensus and schema all agree." }
      : { tone: "bad", label: "Field mismatch", detail: "An attestation commits to this hash, but at least one other committed field describes something else." };

  const step5: StepState = (() => {
    switch (sourceStatus.status) {
      case "PENDING":
        return { tone: "pending", label: "Checking", detail: "Reading the pull request from GitHub." };
      case "MATCH":
        return { tone: "good", label: "Matches", detail: "The reviewed diff is the diff in the pull request." };
      case "MISMATCH":
        return { tone: "bad", label: "Mismatch", detail: "GitHub's diff hashes to a different value." };
      case "HEAD_MOVED":
        return { tone: "warn", label: "Head moved", detail: "The pull request advanced after the review; the reviewed diff cannot be read back." };
      case "SCOPE_TRUNCATED":
        return { tone: "warn", label: "Truncated scope", detail: "The analysis covered part of the pull request, so this check cannot complete." };
      case "UNAVAILABLE":
      case "ERROR":
        return { tone: "warn", label: "Unavailable", detail: "GitHub could not be read. This is a failure to look, not a result." };
      default:
        return { tone: "idle", label: "Not run", detail: "Optional. Binds the document to the code in the repository." };
    }
  })();

  const steps: { n: number; title: string; state: StepState }[] = [
    { n: 1, title: "Evidence loaded", state: step1 },
    { n: 2, title: "Hash computed in this browser", state: step2 },
    { n: 3, title: `${CHAIN_NAME} searched for this document`, state: step3 },
    { n: 4, title: "Committed fields compared", state: step4 },
    { n: 5, title: "Diff checked against GitHub", state: step5 },
  ];

  const headline: { tone: Tone; title: string; detail: string } = !hasText
    ? {
        tone: "idle",
        title: "No evidence loaded",
        detail: `Load a review by id, or paste an evidence bundle. Everything below is computed in this browser and read from ${CHAIN_NAME} through your own RPC endpoint.`,
      }
    : analysisRunning && !computedHash
      ? {
          tone: "pending",
          title: "Recomputing",
          detail: "The document changed. Re-canonicalizing and re-hashing it here before anything is claimed about it.",
        }
    : step1.tone === "bad"
      ? { tone: "bad", title: "Evidence could not be read", detail: hashError ?? "" }
      : step2.tone === "bad" || step3.tone === "bad" || step4.tone === "bad"
        ? {
            tone: "bad",
            title: "Verification failed",
            detail:
              step2.tone === "bad"
                ? "This document does not hash to the value it was issued with. Something in it changed after the commitment was made."
                : step3.tone === "bad"
                  ? "An attestation exists for this review, but it commits to a different document than the one here."
                  : "An attestation commits to this hash, but its other committed fields describe a different pull request.",
          }
        : fullyVerified
          ? {
              tone: "good",
              title: "Review verified",
              detail: `This document is byte-for-byte the one anchored on ${CHAIN_NAME}, and every field that attestation commits to matches what this document says.`,
            }
          : step3.tone === "pending"
            ? { tone: "pending", title: "Checking the chain", detail: `Searching ${CHAIN_NAME} for this document.` }
            : {
                tone: "warn",
                title: "Verification incomplete",
                detail:
                  step3.label === "Not configured"
                    ? "Step 2 is a real integrity check of this document, but no registry is configured, so it cannot be compared against a chain."
                    : step3.label === "Unreadable"
                      ? `${CHAIN_NAME} could not be read, so this document is neither confirmed nor denied.`
                      : "No attestation on chain commits to this document. It may be genuine but never anchored, or modified after anchoring.",
              };

  return (
    <PageShell
      title="Verify evidence"
      description={`Everything decisive happens in this browser: the document is canonicalized and hashed here, its commitments are recomputed here, and ${CHAIN_NAME} is read through your own RPC endpoint. The PRProof API is only ever used to fetch a stored bundle by id, as a convenience.`}
      actions={
        <StatusPill
          tone={headline.tone}
          label={
            headline.tone === "good"
              ? "Verified"
              : headline.tone === "bad"
                ? "Failed"
                : headline.tone === "pending"
                  ? "Checking"
                  : headline.tone === "warn"
                    ? "Incomplete"
                    : "Idle"
          }
        />
      }
    >
      <div className="space-y-5">
        <Verdict
          tone={headline.tone}
          title={headline.title}
          detail={headline.detail}
          size="lg"
        />

        <div className="grid lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] gap-5 items-start">
          {/* The document under examination. Editable on purpose: changing one
              character is the fastest way to see what the commitment is worth. */}
          <Panel
            title="Evidence source"
            subtitle="Editable — change one character and watch every step below"
            className="lg:sticky lg:top-20"
          >
            <div className="flex flex-col sm:flex-row gap-2 mb-3">
              <input
                value={reviewId}
                onChange={(e) => setReviewId(e.target.value)}
                placeholder="Review id (UUID)"
                spellCheck={false}
                className="flex-1 min-w-0 bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-600 px-3 py-2 rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
              <button
                onClick={() => setLoadId(reviewId.trim())}
                disabled={!reviewId.trim() || loading}
                className="inline-flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 px-4 py-2 rounded-lg text-xs font-medium transition-colors shrink-0"
              >
                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Load
              </button>
            </div>

            {loadError && (
              <div className="mb-3">
                <ErrorMessage
                  title="Could not load review"
                  message={loadError.message}
                />
              </div>
            )}

            <textarea
              value={evidenceText}
              onChange={(e) => setEvidenceText(e.target.value)}
              spellCheck={false}
              rows={16}
              placeholder={'{ "schema_version": "1.0", ... }'}
              aria-label="Evidence bundle"
              className="w-full bg-slate-950 border border-slate-800 text-slate-300 placeholder-slate-700 px-3 py-2.5 rounded-lg text-[11px] font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-sky-500/40 resize-y"
            />

            {computedHash && (
              <div className="mt-3 space-y-1.5">
                <HashDisplay
                  label="Computed here"
                  value={computedHash}
                  truncate={false}
                  tone={matchesOriginal === false ? "bad" : "good"}
                />
                {originalHash && (
                  <HashDisplay
                    label="As issued"
                    value={originalHash}
                    truncate={false}
                  />
                )}
              </div>
            )}
          </Panel>

          <div className="lg:hidden">
            <TamperPanel
              currentText={evidenceText}
              originalDocument={loadedReview?.evidence ?? null}
              onChangeText={setEvidenceText}
            />
          </div>

          <div className="space-y-3 min-w-0">
            <ol className="space-y-2">
              {steps.map((step) => (
                <li key={step.n}>
                  <StepRow n={step.n} title={step.title} state={step.state} />
                </li>
              ))}
            </ol>

            <div className="hidden lg:block">
              <TamperPanel
                currentText={evidenceText}
                originalDocument={loadedReview?.evidence ?? null}
                onChangeText={setEvidenceText}
              />
            </div>

            <ProvenanceChain
              bundle={parsedDocument}
              computedHash={computedHash}
              matchesOriginal={matchesOriginal}
              derived={derived}
              attestation={matchingAttestation}
              attestationId={matchingAttestationId}
              chainState={chainRowState}
              fullyVerified={fullyVerified}
            />

            {attestations && attestations.length > 0 && derived && (
              <Panel
                title="Attestations that commit to this document"
                subtitle="Every field recomputed in this browser from the bundle, then compared with the chain"
                flush
                bodyClassName="p-4 space-y-3"
              >
                {attestations.map((a) => (
                  <AttestationCheck
                    key={a.id}
                    id={a.id}
                    attestation={a.attestation}
                    derived={derived}
                  />
                ))}
              </Panel>
            )}

            <SourceCheck
              key={`${parsedSource?.repository ?? ""}#${parsedSource?.diff_hash ?? ""}`}
              source={parsedSource}
              onOutcome={setSourceStatus}
            />

            <Panel title="What a passing verification means">
              <Caveat>
                A passing verification means one thing precisely: this exact
                document is the one that wallet committed at that block time,
                and the fields it commits to describe this pull request. It says
                nothing about whether the reviewers were right.
              </Caveat>
              <p className="text-[13px] text-slate-500 leading-relaxed mt-3">
                Steps 2 to 4 never used a review id, so they need nothing from
                the PRProof API. Save the bundle to a file, reload this page
                with the backend switched off, paste it in, and the result is
                identical.
              </p>
            </Panel>
          </div>
        </div>
      </div>
    </PageShell>
  );
}

type StepState = { tone: Tone; label: string; detail: string };

/**
 * One step of the verification, with its state stated rather than implied.
 *
 * The number carries the sequence; the pill carries the outcome. A step that
 * has not run looks different from one that failed, which looks different from
 * one that could not be attempted.
 */
function StepRow({
  n,
  title,
  state,
}: {
  n: number;
  title: string;
  state: StepState;
}) {
  const idle = state.tone === "idle";

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-lg border px-4 py-3 transition-colors",
        idle
          ? "border-slate-800/70 bg-slate-900/20"
          : state.tone === "good"
            ? "border-emerald-500/20 bg-emerald-500/[0.03]"
            : state.tone === "bad"
              ? "border-red-500/25 bg-red-500/[0.04]"
              : state.tone === "warn"
                ? "border-amber-500/20 bg-amber-500/[0.03]"
                : "border-sky-500/20 bg-sky-500/[0.03]"
      )}
    >
      <span
        className={cn(
          "w-6 h-6 rounded-md border flex items-center justify-center shrink-0 text-[11px] font-mono tabular-nums mt-px",
          idle
            ? "border-slate-800 text-slate-600"
            : "border-slate-700 text-slate-400"
        )}
      >
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3
            className={cn(
              "text-[13px] font-medium leading-snug",
              idle ? "text-slate-500" : "text-slate-100"
            )}
          >
            {title}
          </h3>
          <span className="flex items-center gap-1.5 shrink-0">
            <StatusIcon tone={state.tone} className="w-3.5 h-3.5" />
            <span
              className={cn(
                "text-[10px] uppercase tracking-[0.12em] font-medium",
                state.tone === "good" && "text-emerald-400",
                state.tone === "bad" && "text-red-400",
                state.tone === "warn" && "text-amber-400",
                state.tone === "pending" && "text-sky-400",
                idle && "text-slate-600"
              )}
            >
              {state.label}
            </span>
          </span>
        </div>
        <p className="text-[12px] text-slate-500 mt-1 leading-relaxed">
          {state.detail}
        </p>
      </div>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 text-slate-500 text-sm">
          Loading…
        </div>
      }
    >
      <VerifyInner />
    </Suspense>
  );
}
