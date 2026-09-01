# PRProof Architecture

## System Overview

PRProof is a developer tool that makes AI-assisted code reviews verifiable, auditable, 
and tamper-evident using blockchain attestations.

## Core Principle

> **AI determines the review. Blockchain preserves evidence of the review.**

PRProof does NOT claim that blockchain proves AI reviews are correct.
It proves that a specific review artifact was submitted by a specific wallet at a specific time.

## Component Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend                              │
│                   (Next.js + TypeScript)                      │
│                                                              │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐    │
│  │  Review   │  │  Verify  │  │Dashboard │  │  Wallet  │    │
│  │  Page     │  │  Page    │  │  Page    │  │ Connect  │    │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘    │
│       │              │              │              │          │
│       └──────────────┴──────────────┴──────────────┘          │
│                         │                    │                │
│                    Backend API          Smart Contract        │
│                    (HTTP)               (wagmi/viem)          │
└────────────────────┬─────────────────────┬───────────────────┘
                     │                     │
     ┌───────────────▼───────┐   ┌────────▼────────────┐
     │      Backend API      │   │  Ethereum Sepolia    │
     │      (FastAPI)        │   │                      │
     │                       │   │  PRProofRegistry     │
     │  ┌─────────────────┐  │   │  - submitReview()    │
     │  │  GitHub Service  │  │   │  - getReview()       │
     │  └────────┬────────┘  │   │  - verifyReview()    │
     │           │           │   │  - getReviewerStats() │
     │  ┌────────▼────────┐  │   └──────────────────────┘
     │  │  AI Review Svc   │  │
     │  │  ┌───────────┐  │  │
     │  │  │ Anthropic  │  │  │
     │  │  │ Gemini     │  │  │
     │  │  └───────────┘  │  │
     │  └────────┬────────┘  │
     │           │           │
     │  ┌────────▼────────┐  │
     │  │  Hashing Svc     │  │
     │  │  (SHA-256)       │  │
     │  └────────┬────────┘  │
     │           │           │
     │  ┌────────▼────────┐  │
     │  │  Storage Svc     │  │
     │  │  (SQLite/IPFS)   │  │
     │  └─────────────────┘  │
     └───────────────────────┘
```

## Data Flow

### Review Creation Flow

```
1. User enters GitHub PR URL
2. Frontend sends URL to Backend
3. Backend parses URL, fetches PR from GitHub API
4. Backend normalizes PR data (files, patches, metadata)
5. Backend sends normalized data to AI provider
6. AI returns structured review (validated by Pydantic)
7. Backend canonically serializes review (sorted keys, no whitespace)
8. Backend computes SHA-256 hash of canonical JSON
9. Backend stores review + hash in database
10. Backend returns review + hash + canonical JSON to Frontend
11. Frontend displays review results
12. User connects wallet (MetaMask → Sepolia)
13. User clicks "Anchor Review"
14. Frontend computes:
    - reviewId = keccak256(owner/repo#number-timestamp)
    - repoHash = keccak256(owner/repo)
    - prHash = keccak256(owner/repo#number)
    - reviewHash = SHA-256 hash from backend (as bytes32)
    - riskScore = review.riskScore
15. Frontend calls PRProofRegistry.submitReview(...)
16. User confirms transaction in wallet
17. Transaction is mined on Sepolia
18. Frontend displays transaction hash + explorer link
```

### Verification Flow

```
1. User enters review ID
2. Frontend fetches stored review from Backend
3. Backend returns canonical JSON + stored hash
4. Frontend re-computes SHA-256 of canonical JSON
5. Frontend reads on-chain hash via PRProofRegistry.getReview()
6. Frontend compares computed hash with on-chain hash
7. Result: MATCH = verified, MISMATCH = tampered
```

## Hashing Specification

### Canonical Serialization

The review artifact is serialized to JSON with:
- Keys sorted alphabetically (recursive)
- No whitespace (separators: `(',', ':')`)
- ASCII encoding (`ensure_ascii=True`)

### Hash Algorithm

- **SHA-256** is used to hash the canonical JSON
- The resulting 32-byte hash is stored on-chain as `bytes32`
- SHA-256 was chosen for:
  - Cross-platform reproducibility
  - Wide tooling support
  - Independent verification capability

### What Is Hashed

Only the `ReviewResult` object is hashed, which includes:
- `summary`
- `risk_level`
- `risk_score`
- `findings` (array of structured findings)
- `test_assessment`
- `files_analyzed`
- `model_used`
- `provider`

The following are NOT included in the hash:
- PR metadata (stored separately on-chain as hashes)
- Timestamps
- Review ID
- Storage metadata

## Security Model

### Threat Model

| Threat | Mitigation |
|--------|------------|
| Tampered review | Hash comparison with on-chain commitment |
| Fake review submission | Wallet signature required |
| Leaked API keys | Server-side only, env vars |
| Malicious PR URL | Input validation, URL parsing |
| AI hallucination | Pydantic schema validation |
| Large PR DoS | Size limits, file count limits |

### Privacy

- No source code stored on-chain
- Repository identified by hash only
- Full reviews stored off-chain
- GitHub tokens never sent to frontend

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, TypeScript, Tailwind CSS |
| Web3 | wagmi v2, viem, RainbowKit |
| Backend | Python 3.11+, FastAPI, Pydantic v2 |
| AI | Anthropic Claude / Google Gemini |
| Blockchain | Solidity 0.8.24, Ethereum Sepolia |
| Database | SQLite (dev), PostgreSQL-ready |
| Testing | pytest, Hardhat, Jest |
