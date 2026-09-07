/**
 * On-chain interface to PRProofRegistry.
 *
 * The ABI below is generated from contracts/abi.json, which Hardhat writes
 * from the compiled contract. It is checked in rather than fetched so the
 * frontend builds without a contracts toolchain, and
 * `npm run check:abi` fails the build if the two ever drift apart.
 */
export const PRPROOF_REGISTRY_ABI = [
  {
    "inputs": [
      {
        "internalType": "uint16",
        "name": "agreementBps",
        "type": "uint16"
      }
    ],
    "name": "AgreementOutOfRange",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "bytes32",
        "name": "attestationId",
        "type": "bytes32"
      }
    ],
    "name": "AttestationExists",
    "type": "error"
  },
  {
    "inputs": [],
    "name": "NoReviewers",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "uint8",
        "name": "riskScore",
        "type": "uint8"
      }
    ],
    "name": "RiskScoreOutOfRange",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "bytes32",
        "name": "attestationId",
        "type": "bytes32"
      }
    ],
    "name": "UnknownAttestation",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "string",
        "name": "field",
        "type": "string"
      }
    ],
    "name": "ZeroHash",
    "type": "error"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "bytes32",
        "name": "attestationId",
        "type": "bytes32"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "reviewer",
        "type": "address"
      },
      {
        "indexed": true,
        "internalType": "bytes32",
        "name": "evidenceHash",
        "type": "bytes32"
      },
      {
        "indexed": false,
        "internalType": "bytes32",
        "name": "repositoryHash",
        "type": "bytes32"
      },
      {
        "indexed": false,
        "internalType": "bytes32",
        "name": "pullRequestHash",
        "type": "bytes32"
      },
      {
        "indexed": false,
        "internalType": "bytes32",
        "name": "sourceCommitHash",
        "type": "bytes32"
      },
      {
        "indexed": false,
        "internalType": "uint8",
        "name": "riskScore",
        "type": "uint8"
      },
      {
        "indexed": false,
        "internalType": "enum PRProofRegistry.Consensus",
        "name": "consensus",
        "type": "uint8"
      },
      {
        "indexed": false,
        "internalType": "uint16",
        "name": "agreementBps",
        "type": "uint16"
      },
      {
        "indexed": false,
        "internalType": "uint64",
        "name": "timestamp",
        "type": "uint64"
      }
    ],
    "name": "ReviewAttested",
    "type": "event"
  },
  {
    "inputs": [],
    "name": "attestationCount",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "bytes32",
        "name": "attestationId",
        "type": "bytes32"
      }
    ],
    "name": "exists",
    "outputs": [
      {
        "internalType": "bool",
        "name": "",
        "type": "bool"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "bytes32",
        "name": "attestationId",
        "type": "bytes32"
      }
    ],
    "name": "getAttestation",
    "outputs": [
      {
        "components": [
          {
            "internalType": "address",
            "name": "reviewer",
            "type": "address"
          },
          {
            "internalType": "bytes32",
            "name": "repositoryHash",
            "type": "bytes32"
          },
          {
            "internalType": "bytes32",
            "name": "pullRequestHash",
            "type": "bytes32"
          },
          {
            "internalType": "bytes32",
            "name": "sourceCommitHash",
            "type": "bytes32"
          },
          {
            "internalType": "bytes32",
            "name": "evidenceHash",
            "type": "bytes32"
          },
          {
            "internalType": "uint8",
            "name": "riskScore",
            "type": "uint8"
          },
          {
            "internalType": "uint8",
            "name": "reviewerCount",
            "type": "uint8"
          },
          {
            "internalType": "enum PRProofRegistry.Consensus",
            "name": "consensus",
            "type": "uint8"
          },
          {
            "internalType": "uint16",
            "name": "agreementBps",
            "type": "uint16"
          },
          {
            "internalType": "uint16",
            "name": "evidenceVersion",
            "type": "uint16"
          },
          {
            "internalType": "uint64",
            "name": "timestamp",
            "type": "uint64"
          },
          {
            "internalType": "bool",
            "name": "exists",
            "type": "bool"
          }
        ],
        "internalType": "struct PRProofRegistry.Attestation",
        "name": "",
        "type": "tuple"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "bytes32",
        "name": "evidenceHash",
        "type": "bytes32"
      }
    ],
    "name": "getAttestationsByEvidence",
    "outputs": [
      {
        "internalType": "bytes32[]",
        "name": "",
        "type": "bytes32[]"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "reviewer",
        "type": "address"
      }
    ],
    "name": "getReviewerAttestationCount",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "reviewer",
        "type": "address"
      },
      {
        "internalType": "uint256",
        "name": "offset",
        "type": "uint256"
      },
      {
        "internalType": "uint256",
        "name": "limit",
        "type": "uint256"
      }
    ],
    "name": "getReviewerAttestations",
    "outputs": [
      {
        "internalType": "bytes32[]",
        "name": "page",
        "type": "bytes32[]"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "reviewer",
        "type": "address"
      }
    ],
    "name": "getReviewerStats",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "total",
        "type": "uint256"
      },
      {
        "internalType": "uint256",
        "name": "lowRisk",
        "type": "uint256"
      },
      {
        "internalType": "uint256",
        "name": "mediumRisk",
        "type": "uint256"
      },
      {
        "internalType": "uint256",
        "name": "highRisk",
        "type": "uint256"
      },
      {
        "internalType": "uint256",
        "name": "criticalRisk",
        "type": "uint256"
      },
      {
        "internalType": "uint256",
        "name": "disagreements",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "bytes32",
        "name": "attestationId",
        "type": "bytes32"
      },
      {
        "internalType": "bytes32",
        "name": "repositoryHash",
        "type": "bytes32"
      },
      {
        "internalType": "bytes32",
        "name": "pullRequestHash",
        "type": "bytes32"
      },
      {
        "internalType": "bytes32",
        "name": "sourceCommitHash",
        "type": "bytes32"
      },
      {
        "internalType": "bytes32",
        "name": "evidenceHash",
        "type": "bytes32"
      },
      {
        "internalType": "uint8",
        "name": "riskScore",
        "type": "uint8"
      },
      {
        "internalType": "uint8",
        "name": "reviewerCount",
        "type": "uint8"
      },
      {
        "internalType": "enum PRProofRegistry.Consensus",
        "name": "consensus",
        "type": "uint8"
      },
      {
        "internalType": "uint16",
        "name": "agreementBps",
        "type": "uint16"
      },
      {
        "internalType": "uint16",
        "name": "evidenceVersion",
        "type": "uint16"
      }
    ],
    "name": "submitAttestation",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "bytes32",
        "name": "attestationId",
        "type": "bytes32"
      },
      {
        "internalType": "bytes32",
        "name": "evidenceHash",
        "type": "bytes32"
      }
    ],
    "name": "verifyEvidence",
    "outputs": [
      {
        "internalType": "bool",
        "name": "",
        "type": "bool"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  }
] as const;

// PRProofRegistry.Consensus lives in ./commitments, next to the other values
// an attestation commits to, so that the standalone verification path can be
// compiled and cross-checked without pulling in this file's env-dependent
// configuration.
export { CONSENSUS_ENUM, CONSENSUS_LABEL } from "./commitments";

const RAW_ADDRESS = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ?? "";

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

/**
 * The deployed registry, or null when none is configured.
 *
 * Null rather than the zero address: a zero address is a real address that
 * would silently accept `eth_call`s and return empty structs, which would look
 * exactly like "this evidence was never anchored". The UI has to be able to
 * tell "not deployed" from "not anchored", so the absence is explicit.
 */
export const CONTRACT_ADDRESS: `0x${string}` | null =
  /^0x[0-9a-fA-F]{40}$/.test(RAW_ADDRESS) && RAW_ADDRESS !== ZERO_ADDRESS
    ? (RAW_ADDRESS as `0x${string}`)
    : null;

export const CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 11155111);

export const CHAIN_NAME = CHAIN_ID === 11155111 ? "Sepolia" : `chain ${CHAIN_ID}`;

const EXPLORERS: Record<number, string> = {
  11155111: "https://sepolia.etherscan.io",
  1: "https://etherscan.io",
};

export function explorerTxUrl(txHash: string): string | null {
  const base = EXPLORERS[CHAIN_ID];
  return base ? `${base}/tx/${txHash}` : null;
}

export function explorerAddressUrl(address: string): string | null {
  const base = EXPLORERS[CHAIN_ID];
  return base ? `${base}/address/${address}` : null;
}
