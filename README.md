<div align="center">

# PRProof

### AI reviews code. Blockchain proves the review.

[![CI](https://github.com/your-username/PRProof/actions/workflows/ci.yml/badge.svg)](https://github.com/your-username/PRProof/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Solidity](https://img.shields.io/badge/Solidity-0.8.24-363636.svg)](contracts/)
[![Next.js](https://img.shields.io/badge/Next.js-16-black.svg)](frontend/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg)](backend/)

</div>

---

## Problem

AI-assisted code reviews are becoming standard in development workflows. But there's no way to prove:

- **What** an AI actually reviewed
- **When** the review happened
- **Whether** the review has been modified after the fact
- **Who** submitted the review

Reviews exist as ephemeral text — easily edited, deleted, or fabricated.

## Solution

PRProof makes AI code reviews **verifiable, auditable, and tamper-evident** by combining:

| Layer | Role |
|-------|------|
| **AI** | Intelligence — analyzes code for bugs, security issues, and maintainability |
| **Blockchain** | Trust — creates an immutable, timestamped cryptographic commitment |

> **Important distinction:** PRProof does NOT claim blockchain proves an AI review is *correct*. It proves that *this exact review artifact was submitted by this wallet at this time*.

## How It Works

```
GitHub Pull Request
        ↓
PRProof fetches PR data (GitHub REST API)
        ↓
AI reviews the code (Claude / Gemini)
        ↓
Structured review report with findings + risk score
        ↓
Deterministic canonical serialization
        ↓
SHA-256 hash of review artifact
        ↓
User connects Web3 wallet (MetaMask)
        ↓
Review attestation written to Ethereum Sepolia
        ↓
Anyone can independently verify the review hasn't been modified
```

## Architecture

```
┌─────────────────────────────────────────────────┐
│              Frontend (Next.js)                  │
│   /review  /verify  /dashboard                   │
│   wagmi + viem + RainbowKit                      │
└──────────┬───────────────────┬──────────────────┘
           │ HTTP              │ RPC
┌──────────▼──────────┐  ┌────▼────────────────┐
│   Backend (FastAPI)  │  │  Ethereum Sepolia    │
│                      │  │                      │
│  GitHub Service      │  │  PRProofRegistry.sol │
│  AI Review Engine    │  │  - submitReview()    │
│  Hashing Service     │  │  - getReview()       │
│  SQLite Storage      │  │  - verifyReview()    │
└──────────────────────┘  └──────────────────────┘
```

## AI Review Engine

The AI analyzes pull requests for:

- **Correctness** — logic errors, bugs
- **Security** — vulnerabilities, injection risks
- **Error handling** — missing catches, unvalidated inputs
- **Maintainability** — code quality, complexity
- **Testing** — coverage assessment
- **Performance** — potential bottlenecks

Returns a structured JSON report with:
- Risk level (CRITICAL / HIGH / MEDIUM / LOW)
- Risk score (0-100)
- Individual findings with severity, category, file, line, description, recommendation
- Test assessment

### Provider Abstraction

PRProof supports multiple AI providers through a clean abstraction:

| Provider | Model | Status |
|----------|-------|--------|
| Anthropic | Claude 3.5 Sonnet | ✅ Implemented |
| Google | Gemini 2.0 Flash | ✅ Implemented |

Set via environment variable: `AI_PROVIDER=anthropic` or `AI_PROVIDER=gemini`

## Web3 / Blockchain Layer

### Smart Contract: PRProofRegistry

Deployed on **Ethereum Sepolia** testnet.

**What the contract stores:**
- `reviewId` (bytes32) — unique review identifier
- `reviewer` (address) — wallet that submitted the attestation
- `repoHash` (bytes32) — keccak256 hash of `owner/repo`
- `prHash` (bytes32) — keccak256 hash of `owner/repo#number`
- `reviewHash` (bytes32) — SHA-256 hash of the canonical review JSON
- `riskScore` (uint8) — 0-100
- `timestamp` (uint64) — block timestamp

**What the contract does NOT store:**
- ❌ Source code
- ❌ Repository contents
- ❌ API keys or secrets
- ❌ Full review reports
- ❌ Personal information

## Verification

PRProof provides true cryptographic verification:

```
Stored review JSON
        ↓
Canonical serialization (sorted keys, no whitespace)
        ↓
SHA-256 hash
        ↓
Compare with on-chain hash
        ↓
MATCH → ✓ VERIFIED
MISMATCH → ✕ TAMPERED
```

If anyone modifies even a single character of the review, verification **will fail**.

## Privacy & Security

- No source code stored on-chain (only hashes)
- Repository identified by hash only
- API keys are server-side only, never exposed to frontend
- All inputs validated (URLs, schemas, request sizes)
- AI outputs validated against strict Pydantic schemas
- CORS configured to restrict origins
- No secrets in logs or error messages

## Tech Stack

| Component | Technology |
|-----------|-----------|
| Frontend | Next.js 16, TypeScript, Tailwind CSS |
| Web3 | wagmi v2, viem, RainbowKit |
| Backend | Python 3.11+, FastAPI, Pydantic v2 |
| AI | Anthropic Claude / Google Gemini |
| Blockchain | Solidity 0.8.24, Ethereum Sepolia |
| Database | SQLite (dev), PostgreSQL-ready architecture |
| Testing | pytest, Hardhat/Mocha, TypeScript strict mode |
| CI | GitHub Actions |

## Local Setup

### Prerequisites

- Node.js >= 18
- Python >= 3.11
- MetaMask browser extension
- Sepolia ETH ([faucet](https://sepoliafaucet.com))

### 1. Clone

```bash
git clone https://github.com/your-username/PRProof.git
cd PRProof
```

### 2. Smart Contracts

```bash
cd contracts
npm install
npx hardhat test          # Run tests
npx hardhat compile       # Compile
```

To deploy to Sepolia:
```bash
cp .env.example .env
# Edit .env with SEPOLIA_RPC_URL and DEPLOYER_PRIVATE_KEY
npx hardhat run scripts/deploy.js --network sepolia
```

### 3. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env with your AI_PROVIDER and API key
uvicorn app.main:app --reload --port 8000
```

### 4. Frontend

```bash
cd frontend
npm install
cp .env.example .env.local
# Edit .env.local with NEXT_PUBLIC_CONTRACT_ADDRESS
npm run dev
```

Visit http://localhost:3000

## Environment Variables

### Backend (.env)

```env
# Required: AI Provider
AI_PROVIDER=anthropic          # or "gemini"
ANTHROPIC_API_KEY=sk-ant-...   # Required if using Anthropic
GOOGLE_AI_API_KEY=...          # Required if using Gemini

# Optional
GITHUB_TOKEN=                  # For private repos (optional)
DEBUG=false
CORS_ORIGINS=["http://localhost:3000"]
```

### Frontend (.env.local)

```env
NEXT_PUBLIC_BACKEND_URL=http://localhost:8000
NEXT_PUBLIC_CONTRACT_ADDRESS=0x...  # From contract deployment
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=  # From WalletConnect Cloud
NEXT_PUBLIC_SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_KEY
```

### Contracts (.env)

```env
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_KEY
DEPLOYER_PRIVATE_KEY=your_private_key_here
```

## Running Tests

```bash
# Backend (17 tests)
cd backend && source .venv/bin/activate
python -m pytest tests/ -v

# Smart Contracts (7 tests)
cd contracts
npx hardhat test

# Frontend (type check + build)
cd frontend
npm run build
```

## Project Limitations

This is an MVP with known limitations:

1. **Public repos only** — GitHub OAuth/App not yet implemented
2. **SQLite storage** — not suitable for production scale (PostgreSQL-ready architecture)
3. **No IPFS** — reviews stored locally; architecture supports IPFS addition
4. **Sepolia only** — testnet deployment; mainnet would require audit
5. **No automatic PR integration** — manual URL input (webhook support planned)
6. **AI reviews are advisory** — blockchain proves the review existed, not that it's correct
7. **No rate limiting** — production would need proper rate limiting middleware
8. **Smart contract not audited** — do not use in production without audit

## Roadmap

### V2
- [ ] GitHub App integration
- [ ] Automatic PR reviews via webhooks
- [ ] Review comments posted to GitHub
- [ ] Team dashboards
- [ ] PostgreSQL support
- [ ] IPFS storage

### V3
- [ ] Multiple AI reviewers per PR
- [ ] Human + AI review attestations
- [ ] Reviewer reputation system
- [ ] Cross-platform support (GitLab, Bitbucket)

### V4
- [ ] Agent identity and policies
- [ ] ERC-8004 identity/reputation concepts
- [ ] Mainnet deployment
- [ ] Enterprise features

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## Security

See [SECURITY.md](SECURITY.md) for security policy and responsible disclosure.

## License

[MIT](LICENSE)
