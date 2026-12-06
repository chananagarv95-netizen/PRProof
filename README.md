<div align="center">

<img src="docs/img/hero.svg" alt="PRProof attestation certificate: reviewer A, reviewer B, agreed and differing findings and a SHA-256 value, stamped VERIFIED; then one character changes, the hash no longer matches, and a red VOID stamp lands" width="100%">

![License: MIT](https://img.shields.io/badge/License-MIT-8a6d2f.svg?labelColor=1f3a5f)
![Solidity](https://img.shields.io/badge/Solidity-0.8.24-363636?labelColor=1f3a5f&logo=solidity)
![Next.js](https://img.shields.io/badge/Next.js-16-black?labelColor=1f3a5f&logo=nextdotjs)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?labelColor=1f3a5f&logo=fastapi&logoColor=white)
![Network](https://img.shields.io/badge/Ethereum-Sepolia_testnet-6f7cf7?labelColor=1f3a5f&logo=ethereum&logoColor=white)

<br>

<h3><b>&#10086; &nbsp;Notarized evidence of what an AI review actually said&nbsp; &#10086;</b></h3>

<p><em>PRProof does not try to prove an AI was right. It produces verifiable evidence<br>
of what an AI review actually contained, and commits it to a public, timestamped hash<br>
that anyone can check for themselves.</em></p>

</div>

---

**PRProof does not try to prove an AI was right. It produces verifiable evidence
of what an AI review actually contained** — the exact diff it was shown, what
each of two independent reviewers concluded, where they disagreed — and commits
that artifact to a public, timestamped hash anyone can check for themselves.

> [!NOTE]
> **At a glance**
>
> | | |
> |---|---|
> | **What it is** | A tool that has two independent AI reviewers read a pull request, compares them, and commits a SHA-256 fingerprint (a hash) of the result to the Ethereum Sepolia test network. |
> | **Who it is for** | Anyone who wants a review of AI-assisted code that can be checked later, not just trusted. |
> | **What you need to run it** | Node.js 18+, Python 3.11+, an AI provider key (Anthropic or Google), and, for the on-chain half, MetaMask and Sepolia ETH. See [Demo in two minutes](#-demo-in-two-minutes). |
> | **What you need to verify** | Only an evidence bundle, a SHA-256 tool and any Ethereum RPC endpoint. See [How to Verify It Yourself](#-how-to-verify-it-yourself). |

## &#167; Problem

AI-assisted code review is becoming standard. Nothing about it is checkable
after the fact:

- **What** the model was actually shown — the diff, at which commits
- **What** it actually said, before anyone edited the summary
- **When** the review happened, and **who** produced it
- **Whether** a second opinion agreed, or quietly disagreed

Reviews live as ephemeral text in a PR comment: easy to edit, delete, or write
by hand and attribute to a model.

## &#167; Solution

Three layers, each doing one job and claiming nothing beyond it:

| Layer | Role | What it establishes |
|-------|------|---------------------|
| **AI** | Intelligence | Two reviewers read the same diff independently; a deterministic layer compares them |
| **Cryptography** | Integrity | One canonical document, one SHA-256 — change a character and the hash changes |
| **Blockchain** | Public timestamp | A wallet commits that 32-byte hash to Sepolia, publicly and irreversibly |

> [!IMPORTANT]
> **The distinction that matters:** anchoring proves *this exact review artifact
> was submitted by this wallet at this time, and has not changed since*. It says
> nothing about whether the review was correct — a chain cannot know that, and
> PRProof never claims it does.

### Why it is checkable, not just claimed

A verifier needs nothing from this project's servers. They hash the evidence
bundle in their own browser, search the chain by that hash through their own RPC
endpoint, recompute every field the attestation stores, and — optionally — re-derive
the diff hash straight from the GitHub API. The reproduction procedure is written
out in [`docs/VERIFICATION.md`](docs/VERIFICATION.md), and the browser
implementation is checked against the server's on every build.

> [!TIP]
> **Try the failure case first:** open `/verify`, load a review, and press one of
> the tamper buttons. One changed field, and the page names which field, which
> commitments it breaks, and flips from VERIFIED to FAILED.

## &#167; How to Verify It Yourself

Nothing here asks you to trust PRProof's servers. With an evidence bundle (a JSON file), a SHA-256
implementation and any Ethereum RPC endpoint, you can reproduce the result. The full procedure,
including the canonicalization rules and the reference implementations, is in
[`docs/VERIFICATION.md`](docs/VERIFICATION.md).

1. **Canonicalize.** Serialize the bundle with sorted keys, no whitespace, UTF-8, integers only.
2. **Hash.** Take the SHA-256 of that canonical text. The digest is the 32-byte value stored on chain.
3. **Find it on chain.** Call `getAttestationsByEvidence(bytes32)` on `PRProofRegistry` with your own hash.
   An empty answer means no attestation commits to this exact document.
4. **Check the other committed fields.** Recompute repository, pull request, commit range, risk score,
   reviewer count, consensus and agreement from the bundle and compare each with what the attestation stores.
5. **Check the source binding (optional).** Re-derive `source.diff_hash` from the GitHub diff between
   `base_commit` and `head_commit`.

Or do steps 1 to 4 in your browser at `/verify`: edit one character of the bundle and the hash, the chain
lookup and the page's verdict all change.

## &#167; How It Works

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"Georgia, 'Times New Roman', serif","primaryColor":"#fbf6e9","primaryTextColor":"#3b2f1a","primaryBorderColor":"#a8832d","lineColor":"#1f3a5f","tertiaryColor":"#f4ecd4"}}}%%
flowchart TD
  A(["GitHub pull request"]) --> B["Fetch the diff<br/>(GitHub REST API)"]
  B --> C["Two independent AI reviewers<br/>(Claude / Gemini)"]
  C --> D["Deterministic comparison<br/>agreements and disagreements"]
  D --> E["Canonical review document"]
  E --> F["SHA-256 of the document"]
  F --> G["Wallet signs and submits the hash"]
  G --> H[("Ethereum Sepolia<br/>PRProofRegistry")]
  H --> I{{"Anyone re-hashes the bundle<br/>and checks the chain"}}
  classDef a fill:#fbf6e9,stroke:#a8832d,stroke-width:2px,color:#3b2f1a
  classDef b fill:#f4ecd4,stroke:#1f3a5f,stroke-width:2px,color:#1f3a5f
  classDef c fill:#e9f1e6,stroke:#1b6b45,stroke-width:2px,color:#1b6b45
  class A,B a
  class C,D,E,F b
  class G,H,I c
```

## &#167; Architecture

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

## &#167; AI Review Engine

The AI analyzes pull requests for:

| Area | What it looks at |
|------|------------------|
| **Correctness** | logic errors, bugs |
| **Security** | vulnerabilities, injection risks |
| **Error handling** | missing catches, unvalidated inputs |
| **Maintainability** | code quality, complexity |
| **Testing** | coverage assessment |
| **Performance** | potential bottlenecks |

Returns a structured JSON report (a machine-readable file) with:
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

## &#167; Web3 / Blockchain Layer

### Smart Contract: PRProofRegistry

Deployed on **Ethereum Sepolia** testnet.

**What the contract stores:**

| Field | Type | Meaning |
|-------|------|---------|
| `reviewId` | bytes32 | unique review identifier |
| `reviewer` | address | wallet that submitted the attestation |
| `repoHash` | bytes32 | keccak256 hash of `owner/repo` |
| `prHash` | bytes32 | keccak256 hash of `owner/repo#number` |
| `reviewHash` | bytes32 | SHA-256 hash of the canonical review JSON |
| `riskScore` | uint8 | 0-100 |
| `timestamp` | uint64 | block timestamp |

> [!IMPORTANT]
> **What the contract does NOT store:**
> - ❌ Source code
> - ❌ Repository contents
> - ❌ API keys or secrets
> - ❌ Full review reports
> - ❌ Personal information

## &#167; Verification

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

> [!WARNING]
> If anyone modifies even a single character of the review, verification **will fail**.

## &#167; Privacy & Security

- No source code stored on-chain (only hashes)
- Repository identified by hash only
- API keys are server-side only, never exposed to frontend
- All inputs validated (URLs, schemas, request sizes)
- AI outputs validated against strict Pydantic schemas
- CORS configured to restrict origins
- No secrets in logs or error messages

## &#167; Tech Stack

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

## &#167; Demo in two minutes

Two terminals to run the product; a third only if you want the on-chain half. Check it worked: the frontend opens at http://localhost:3000.

```bash
# 1. Backend — needs ANTHROPIC_API_KEY or GOOGLE_AI_API_KEY
#    to run real reviews
cd backend && python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload
# backend is now at http://localhost:8000

# 2. Frontend
cd frontend && npm install
cp .env.example .env.local
npm run dev
# frontend is now at http://localhost:3000

# 3. Optional — the registry, for the anchoring and
#    on-chain verification steps
cd contracts && npm install
cp .env.example .env
# edit .env: SEPOLIA_RPC_URL + a funded DEPLOYER_PRIVATE_KEY
npm run deploy:sepolia
# then put the printed address in frontend/.env.local
# as NEXT_PUBLIC_CONTRACT_ADDRESS
```

Then walk the product in the order it builds its claim:

| Step | Where | What to look at |
|------|-------|-----------------|
| 1 | `/review` | Paste a public pull request URL and fetch it — repository, both commit SHAs, and the diff |
| 2 | `/review` | Run the reviewers. Reviewer B re-reads the same diff and never sees A's conclusions |
| 3 | `/review` | **Consensus** — agreement score, shared findings, and what each reviewer saw alone |
| 4 | `/review` | **Evidence** — the canonical artifact, re-hashed in your browser next to the server's hash |
| 5 | `/review` | **Blockchain proof** — anchor the 32-byte commitment from your own wallet |
| 6 | `/verify` | The provenance chain, the five checks, and the attestation compared field by field |
| 7 | `/verify` | **Press a tamper button.** One changed field, and verification fails — with the field named |

The last step is the point of the product. Pressing *Lower a reviewer's score*
rewrites one field locally and the page immediately reports:

```
reviews[0].risk_score   changed   74 → 5
Breaks: evidence hash, on-chain risk score
```

Every check flips from VERIFIED to FAILED, and *Restore original* brings it
back. Nothing is sent anywhere and no transaction is submitted — the result is
the page's ordinary verification path, not a demo branch.

> [!NOTE]
> Without an AI key the review page says so plainly rather than inventing a review;
> without a contract address the blockchain panels say so rather than implying an
> anchor. Both are honest demo states, and both are worth showing.

## &#167; Local Setup

### Prerequisites

| You need | Why |
|----------|-----|
| Node.js >= 18 | frontend and contracts |
| Python >= 3.11 | backend |
| MetaMask browser extension | wallet that signs the anchor transaction |
| Sepolia ETH ([faucet](https://sepoliafaucet.com)) | test-network funds for gas (the fee for a transaction) |

### &#167; Step 1 · Clone

Copies the project to your machine.


```bash
git clone https://github.com/your-username/PRProof.git
cd PRProof
```

### &#167; Step 2 · Smart Contracts

Installs, tests and compiles the registry contract (Hardhat is the Ethereum build tool).


```bash
cd contracts
npm install
npx hardhat test          # Run tests
npx hardhat compile       # Compile
```

Check it worked: `npx hardhat test` ends with all tests passing.

To deploy to Sepolia:
```bash
cp .env.example .env
# Edit .env with SEPOLIA_RPC_URL and DEPLOYER_PRIVATE_KEY
npx hardhat run scripts/deploy.js --network sepolia
```

### &#167; Step 3 · Backend

Creates a private Python environment, installs the API server and starts it on port 8000.


```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env with your AI_PROVIDER and API key
uvicorn app.main:app --reload --port 8000
```

### &#167; Step 4 · Frontend

Installs and starts the web app.


```bash
cd frontend
npm install
cp .env.example .env.local
# Edit .env.local with NEXT_PUBLIC_CONTRACT_ADDRESS
npm run dev
```

Check it worked: visit http://localhost:3000

## &#167; Environment Variables

<details>
<summary>Backend, frontend and contract settings (click to open)</summary>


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

> [!WARNING]
> Keep `DEPLOYER_PRIVATE_KEY` and API keys in `.env` files only; never commit them.

</details>

## &#167; Running Tests

```bash
# Backend — 201 tests
cd backend && source .venv/bin/activate
python -m pytest tests/ -v

# Smart contracts — 46 tests, including an end-to-end suite that
# anchors a bundle the backend actually produced and checks
# ten single-field tamper cases
cd contracts
npx hardhat test

# Frontend — type check plus the cross-language checks that pin the
# browser implementations to the backend's golden fixtures
cd frontend
# typecheck + canonical + commitments + diff + tamper + ABI/call-site
npm test
npm run lint
npm run build
```

> [!NOTE]
> The cross-language checks are the ones that matter most: canonicalization,
> commitment derivation and diff normalization each exist twice, in Python and in
> TypeScript, and a divergence between them would make browser verification
> silently contradict the server. Each is pinned to a golden fixture (a saved
> known-good answer) generated by `backend/tests/gen_vectors.py` and asserted
> from both sides in CI.

## &#167; Project Limitations

> [!WARNING]
> This is an MVP (a first working version) with known limitations. Read these before relying on it.


1. **Public repos only** — GitHub OAuth/App not yet implemented
2. **SQLite storage** — not suitable for production scale (PostgreSQL-ready architecture)
3. **No IPFS** — reviews stored locally; architecture supports IPFS addition
4. **Sepolia only** — testnet deployment; mainnet would require audit
5. **No automatic PR integration** — manual URL input (webhook support planned)
6. **AI reviews are advisory** — blockchain proves the review existed, not that it's correct
7. **No rate limiting** — production would need proper rate limiting middleware
8. **Smart contract not audited** — do not use in production without audit

## &#167; Roadmap

<details>
<summary>V2, V3 and V4 plans (click to open)</summary>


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

</details>

## &#167; Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## &#167; Security

See [SECURITY.md](SECURITY.md) for security policy and responsible disclosure.

## &#167; License

[MIT](LICENSE)
