import { useReadContract, useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { PRPROOF_REGISTRY_ABI, CONTRACT_ADDRESS } from '@/lib/contract';
import { keccak256, stringToHex } from 'viem';

export function useSubmitReview() {
  const { writeContract, data: hash, isPending, error } = useWriteContract();

  const { isLoading: isConfirming, isSuccess: isConfirmed } =
    useWaitForTransactionReceipt({ hash });

  const anchorReview = async (
    reviewId: string,
    owner: string,
    repo: string,
    prNumber: number,
    reviewHashHex: string,
    riskScore: number
  ) => {
    const repoHash = keccak256(stringToHex(`${owner}/${repo}`));
    const prHash = keccak256(stringToHex(`${owner}/${repo}#${prNumber}`));

    // Convert the review_id (UUID) to bytes32 via keccak256
    const reviewIdBytes32 = keccak256(stringToHex(reviewId));

    // reviewHash from backend is already 0x-prefixed 64-char hex (SHA-256)
    const formattedReviewHash = (reviewHashHex.startsWith('0x')
      ? reviewHashHex
      : `0x${reviewHashHex}`) as `0x${string}`;

    writeContract({
      address: CONTRACT_ADDRESS,
      abi: PRPROOF_REGISTRY_ABI,
      functionName: 'submitReview',
      args: [
        reviewIdBytes32,
        repoHash,
        prHash,
        formattedReviewHash,
        riskScore,
      ],
    });
  };

  return { anchorReview, isPending, isConfirming, isConfirmed, hash, error };
}

export function useGetReview(reviewId: `0x${string}` | undefined) {
  return useReadContract({
    address: CONTRACT_ADDRESS,
    abi: PRPROOF_REGISTRY_ABI,
    functionName: 'getReview',
    args: reviewId ? [reviewId] : undefined,
    query: {
      enabled: !!reviewId,
    },
  });
}

export function useGetReviewsByReviewer(reviewer: `0x${string}` | undefined) {
  return useReadContract({
    address: CONTRACT_ADDRESS,
    abi: PRPROOF_REGISTRY_ABI,
    functionName: 'getReviewsByReviewer',
    args: reviewer ? [reviewer] : undefined,
    query: {
      enabled: !!reviewer,
    },
  });
}

export function useGetReviewerStats(reviewer: `0x${string}` | undefined) {
  return useReadContract({
    address: CONTRACT_ADDRESS,
    abi: PRPROOF_REGISTRY_ABI,
    functionName: 'getReviewerStats',
    args: reviewer ? [reviewer] : undefined,
    query: {
      enabled: !!reviewer,
    },
  });
}
