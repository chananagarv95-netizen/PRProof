"use client";

/**
 * React bindings for PRProofRegistry.
 *
 * Two rules hold throughout this file:
 *
 *  1. Anchoring arguments are never assembled in the browser. They come from
 *     the API's `onchain` block, derived from the same bundle that was hashed,
 *     so the UI cannot display one evidence bundle and anchor another.
 *  2. Reads return `undefined` while loading and are never coerced into a
 *     falsy "not found", because "we don't know yet" and "not anchored" mean
 *     very different things to someone verifying evidence.
 */

import {
  useAccount,
  useReadContract,
  useReadContracts,
  useWriteContract,
  useWaitForTransactionReceipt,
} from "wagmi";
import { CONTRACT_ADDRESS, PRPROOF_REGISTRY_ABI } from "@/lib/contract";
import type { OnchainArgs, OnchainAttestation } from "@/types";

export class ContractNotConfiguredError extends Error {
  constructor() {
    super(
      "No PRProofRegistry address is configured. Deploy the contract and set " +
        "NEXT_PUBLIC_CONTRACT_ADDRESS before anchoring."
    );
    this.name = "ContractNotConfiguredError";
  }
}

const base = CONTRACT_ADDRESS
  ? { address: CONTRACT_ADDRESS, abi: PRPROOF_REGISTRY_ABI }
  : undefined;

/** Anchor an evidence commitment with the connected wallet. */
export function useAnchorEvidence() {
  const { writeContract, data: txHash, isPending, error, reset } = useWriteContract();
  const {
    isLoading: isConfirming,
    isSuccess: isConfirmed,
    data: receipt,
    error: receiptError,
  } = useWaitForTransactionReceipt({ hash: txHash });

  const anchor = (onchain: OnchainArgs) => {
    if (!base) throw new ContractNotConfiguredError();
    writeContract({
      ...base,
      functionName: "submitAttestation",
      args: [
        onchain.attestation_id as `0x${string}`,
        onchain.repository_hash as `0x${string}`,
        onchain.pull_request_hash as `0x${string}`,
        onchain.source_commit_hash as `0x${string}`,
        onchain.evidence_hash as `0x${string}`,
        onchain.risk_score,
        onchain.reviewer_count,
        onchain.consensus,
        onchain.agreement_bps,
        onchain.evidence_version,
      ],
    });
  };

  return {
    anchor,
    txHash,
    receipt,
    isPending,
    isConfirming,
    isConfirmed,
    error: error ?? receiptError ?? null,
    reset,
    available: base !== undefined,
  };
}

/**
 * The verification primitive: does this attestation id commit to this hash?
 *
 * Paired with `useAttestationExists` so a caller can tell "never anchored"
 * from "anchored under a different hash" -- the contract returns false for
 * both.
 */
export function useVerifyEvidence(
  attestationId: `0x${string}` | undefined,
  evidenceHash: `0x${string}` | undefined
) {
  return useReadContract({
    ...(base as NonNullable<typeof base>),
    functionName: "verifyEvidence",
    args: attestationId && evidenceHash ? [attestationId, evidenceHash] : undefined,
    query: { enabled: Boolean(base && attestationId && evidenceHash) },
  });
}

/**
 * Every attestation anchored for a given evidence hash.
 *
 * This is the lookup that makes verification independent of PRProof. An
 * attestation id is derived from a review id, which only this backend holds;
 * a third party who was handed nothing but an evidence bundle JSON file has no
 * way to compute one. Keying the search on the evidence hash instead means
 * that party hashes the bundle in their own browser, asks the chain through
 * their own RPC endpoint, and needs this server for precisely nothing.
 *
 * An empty array is a real answer -- "no attestation commits to this exact
 * document" -- and is distinct from `undefined`, which only means the read has
 * not returned yet.
 */
export function useAttestationsByEvidence(evidenceHash: `0x${string}` | undefined) {
  return useReadContract({
    ...(base as NonNullable<typeof base>),
    functionName: "getAttestationsByEvidence",
    args: evidenceHash ? [evidenceHash] : undefined,
    query: { enabled: Boolean(base && evidenceHash) },
  });
}

/**
 * Read several attestations at once.
 *
 * Batched rather than a hook per id: the number of attestations for one
 * evidence hash is not known until the chain answers, and React does not allow
 * a hook count that varies between renders.
 */
export function useAttestations(ids: readonly `0x${string}`[] | undefined) {
  const result = useReadContracts({
    contracts: (ids ?? []).map((id) => ({
      ...(base as NonNullable<typeof base>),
      functionName: "getAttestation" as const,
      args: [id] as const,
    })),
    query: { enabled: Boolean(base && ids && ids.length > 0) },
  });

  // Pair each record with the id it was read under, and drop reverted reads
  // rather than rendering a half-populated struct as though it were real.
  const attestations = result.data
    ? result.data
        .map((entry, i) => ({
          id: (ids as readonly `0x${string}`[])[i],
          attestation: entry.status === "success"
            ? (entry.result as unknown as OnchainAttestation)
            : null,
        }))
        .filter((e): e is { id: `0x${string}`; attestation: OnchainAttestation } =>
          e.attestation !== null
        )
    : undefined;

  return { ...result, attestations };
}

export function useAttestationExists(attestationId: `0x${string}` | undefined) {
  return useReadContract({
    ...(base as NonNullable<typeof base>),
    functionName: "exists",
    args: attestationId ? [attestationId] : undefined,
    query: { enabled: Boolean(base && attestationId) },
  });
}

/** Full attestation record. Reverts on chain for an unknown id, so callers
 *  should gate on `useAttestationExists` before rendering an error. */
export function useAttestation(attestationId: `0x${string}` | undefined) {
  return useReadContract({
    ...(base as NonNullable<typeof base>),
    functionName: "getAttestation",
    args: attestationId ? [attestationId] : undefined,
    query: { enabled: Boolean(base && attestationId), retry: false },
  });
}

export function useReviewerAttestationCount(reviewer: `0x${string}` | undefined) {
  return useReadContract({
    ...(base as NonNullable<typeof base>),
    functionName: "getReviewerAttestationCount",
    args: reviewer ? [reviewer] : undefined,
    query: { enabled: Boolean(base && reviewer) },
  });
}

/** One page of a reviewer's history. The contract paginates deliberately. */
export function useReviewerAttestations(
  reviewer: `0x${string}` | undefined,
  offset = 0,
  limit = 25
) {
  return useReadContract({
    ...(base as NonNullable<typeof base>),
    functionName: "getReviewerAttestations",
    args: reviewer ? [reviewer, BigInt(offset), BigInt(limit)] : undefined,
    query: { enabled: Boolean(base && reviewer) },
  });
}

/**
 * Aggregate counts for a reviewer.
 *
 * Returned as a named object rather than the raw tuple: positional access to a
 * six-element tuple is exactly how a "high risk" count ends up rendered in the
 * "low risk" tile.
 */
export function useReviewerStats(reviewer: `0x${string}` | undefined) {
  const result = useReadContract({
    ...(base as NonNullable<typeof base>),
    functionName: "getReviewerStats",
    args: reviewer ? [reviewer] : undefined,
    query: { enabled: Boolean(base && reviewer) },
  });

  const raw = result.data as readonly bigint[] | undefined;
  const stats = raw
    ? {
        total: Number(raw[0]),
        lowRisk: Number(raw[1]),
        mediumRisk: Number(raw[2]),
        highRisk: Number(raw[3]),
        criticalRisk: Number(raw[4]),
        disagreements: Number(raw[5]),
      }
    : undefined;

  return { ...result, stats };
}

/** Whether the connected wallet is on the chain the contract lives on. */
export function useOnExpectedChain(expectedChainId: number) {
  const { chainId, isConnected } = useAccount();
  return {
    isConnected,
    chainId,
    onExpectedChain: isConnected && chainId === expectedChainId,
  };
}
