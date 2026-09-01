export const PRPROOF_REGISTRY_ABI = [
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true, "internalType": "bytes32", "name": "reviewId", "type": "bytes32" },
      { "indexed": true, "internalType": "address", "name": "reviewer", "type": "address" },
      { "indexed": false, "internalType": "bytes32", "name": "repoHash", "type": "bytes32" },
      { "indexed": false, "internalType": "bytes32", "name": "prHash", "type": "bytes32" },
      { "indexed": false, "internalType": "bytes32", "name": "reviewHash", "type": "bytes32" },
      { "indexed": false, "internalType": "uint8", "name": "riskScore", "type": "uint8" },
      { "indexed": false, "internalType": "uint64", "name": "timestamp", "type": "uint64" }
    ],
    "name": "ReviewSubmitted",
    "type": "event"
  },
  {
    "inputs": [
      { "internalType": "bytes32", "name": "reviewId", "type": "bytes32" }
    ],
    "name": "getReview",
    "outputs": [
      {
        "components": [
          { "internalType": "address", "name": "reviewer", "type": "address" },
          { "internalType": "bytes32", "name": "repoHash", "type": "bytes32" },
          { "internalType": "bytes32", "name": "prHash", "type": "bytes32" },
          { "internalType": "bytes32", "name": "reviewHash", "type": "bytes32" },
          { "internalType": "uint8", "name": "riskScore", "type": "uint8" },
          { "internalType": "uint64", "name": "timestamp", "type": "uint64" },
          { "internalType": "bool", "name": "exists", "type": "bool" }
        ],
        "internalType": "struct PRProofRegistry.Review",
        "name": "",
        "type": "tuple"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "address", "name": "reviewer", "type": "address" }
    ],
    "name": "getReviewerStats",
    "outputs": [
      { "internalType": "uint256", "name": "total", "type": "uint256" },
      { "internalType": "uint256", "name": "lowRisk", "type": "uint256" },
      { "internalType": "uint256", "name": "mediumRisk", "type": "uint256" },
      { "internalType": "uint256", "name": "highRisk", "type": "uint256" }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "address", "name": "reviewer", "type": "address" }
    ],
    "name": "getReviewsByReviewer",
    "outputs": [
      { "internalType": "bytes32[]", "name": "", "type": "bytes32[]" }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "reviewCount",
    "outputs": [
      { "internalType": "uint256", "name": "", "type": "uint256" }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "bytes32", "name": "reviewId", "type": "bytes32" },
      { "internalType": "bytes32", "name": "repoHash", "type": "bytes32" },
      { "internalType": "bytes32", "name": "prHash", "type": "bytes32" },
      { "internalType": "bytes32", "name": "reviewHash", "type": "bytes32" },
      { "internalType": "uint8", "name": "riskScore", "type": "uint8" }
    ],
    "name": "submitReview",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "bytes32", "name": "reviewId", "type": "bytes32" },
      { "internalType": "bytes32", "name": "reviewHash", "type": "bytes32" }
    ],
    "name": "verifyReview",
    "outputs": [
      { "internalType": "bool", "name": "", "type": "bool" }
    ],
    "stateMutability": "view",
    "type": "function"
  }
] as const;

export const CONTRACT_ADDRESS = (process.env.NEXT_PUBLIC_CONTRACT_ADDRESS as `0x${string}`) || '0x0000000000000000000000000000000000000000';
