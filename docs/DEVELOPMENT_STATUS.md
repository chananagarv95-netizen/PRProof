# Development status

Last updated: 2026-09-07 (second pass)

## Current state

The full pipeline is implemented end to end and every layer is exercised by
tests:

```
GitHub PR → Reviewer A → independent Reviewer B → deterministic consensus
          → canonical evidence bundle → SHA-256 commitment
          → Sepolia attestation → independent verification
```

| Layer | Location | State |
| --- | --- | --- |
| GitHub ingestion | `backend/app/services/github.py` | Complete. Real API; scope limits recorded in `PRInfo.truncated` / `omitted_reason` rather than silently reviewing part of a PR. |
| AI providers | `backend/app/services/{ai_provider,ai_factory,anthropic_provider,gemini_provider}.py` | Complete. Raises `AIProviderError` with no credentials; never substitutes a synthetic review. |
| Prompts | `backend/app/services/prompts.py` | Complete. Untrusted diff content is nonce-fenced; instructions live only in the system prompt. |
| Consensus | `backend/app/services/consensus.py` | Complete. Pure arithmetic over two structured reviews, no third model. Score in basis points. |
| Source fingerprint | `backend/app/services/source_fingerprint.py` | Complete. Binds evidence to repo, PR number, base/head SHAs and a normalized diff. |
| Canonicalization | `backend/app/services/canonical.py`, `frontend/src/lib/canonical.ts` | Complete, cross-language pinned. |
| Commitments | `backend/app/services/commitments.py`, `frontend/src/lib/commitments.ts` | Complete, cross-language pinned. |
| Contract | `contracts/contracts/PRProofRegistry.sol` | Complete. Commitments only; no source, review text or personal data on chain. |
| Frontend | `frontend/src/app/{review,verify,dashboard}` | Complete. |

## What this session changed

### 1. Independent verification no longer depends on the PRProof server (P0)

This was the material gap. `getAttestationsByEvidence` existed in the contract
and in the ABI but nothing used it, so the verify page could only reach the
chain after asking the API for `onchain.attestation_id`. An attestation id is
derived from a review id that only the backend holds — so the last stage of the
pipeline, the one whose entire purpose is not needing to trust anyone, required
the backend to be running and honest.

- Added `useAttestationsByEvidence` and a batched `useAttestations`
  (`frontend/src/hooks/useContract.ts`). The chain is now searched by a hash the
  browser computed itself.
- `/verify` finds attestations from a pasted bundle with the API switched off.
- Added a field-by-field cross-check (`frontend/src/components/review/AttestationCheck.tsx`).
  Matching the evidence hash alone proves two 32-byte values are equal and
  nothing about whether the commitment describes *this* PR, so the repository,
  pull request, commit range, risk score, reviewer count, consensus outcome,
  agreement score and schema version are all recomputed in-browser and compared
  against what the attestation stores.
- The retained by-id lookup is now only a fallback, used to distinguish "never
  anchored" from "anchored, but this document differs".

### 2. Commitment derivation extracted and pinned across languages

`_onchain_args` was private to `review_routes.py`, so a verifier had no
implementation to mirror.

- New `backend/app/services/commitments.py`, with `derive_from_bundle`
  deliberately excluding the attestation id — it returns exactly what a third
  party can compute holding only the bundle.
- New `frontend/src/lib/commitments.ts` mirroring it.
- New golden fixture `backend/tests/fixtures/commitment_vectors.json`, generated
  by `backend/tests/gen_vectors.py`, asserted by both
  `backend/tests/test_cross_language.py` and
  `frontend/scripts/check-commitments.mjs`.

### 3. Reviewer independence is now pinned by tests

The product's signature property had no test. A future change passing review A
into reviewer B "for context" would have looked like an improvement, broken
nothing, and passed the whole suite.

`backend/tests/test_independence.py` records every argument each reviewer
receives and fails if reviewer B is handed a `ReviewResult`. Confirmed to fire:
adding `prior=review_a` to the reviewer B call fails 2 tests.

### 4. The positional anchoring call site is now checked against the ABI

`submitAttestation` takes three consecutive `uint8`s and two consecutive
`uint16`s. Transposing an adjacent same-type pair encodes cleanly, is accepted
by the contract, and permanently anchors a reviewer count as a risk score. No
type checker sees it, and the ABI comparison did not either — the ABI is still
correct; the *call* is wrong.

`frontend/scripts/check-abi.mjs` now parses the args array in `useContract.ts`
and compares its order against the ABI. Confirmed to fire on a transposition.

### 5. `docs/VERIFICATION.md`

Referenced from `canonical.py` and `review_routes.py` but never written. Now
contains the full reproduction procedure, including a shell one-liner verified
in this session to reproduce a real bundle hash exactly.

### 6. Cleanups

- `npm run lint` was failing with 4 errors; now clean. The verify page's two
  hand-rolled async effects became one `useQuery`, keyed on the bundle text so
  an edit discards the previous result instead of briefly showing a stale hash
  against edited text — which matters for the tamper demonstration specifically.
- CI now runs `lint`, `check:canonical`, `check:commitments` and `check:abi`.
  Previously it ran only `tsc --noEmit` and `build`, so the cross-language
  guarantees were never enforced.

## Session 2026-09-07

### 1. The entire UI was rendering unstyled (P0)

`frontend/src/app/globals.css` used the Tailwind v3 directives
(`@tailwind base/components/utilities`) while the project depends on Tailwind
v4. Under v4 those parse without error but bring no theme with them, so every
utility that reads a theme value -- colour, spacing, radius, type scale --
generated nothing. Layout utilities such as `flex` and `uppercase` still
applied, which is why the result looked like a styling mistake rather than a
missing import: the compiled stylesheet contained 55 selectors for the whole
application.

Replaced with `@import "tailwindcss"` plus a small `@theme` block. Confirmed in
a browser: the application now renders as designed.

### 2. A failed chain read was reported as "not anchored"

`/verify` folded an RPC error into the same branch as an empty result, so an
unreachable endpoint produced a confident *"No attestation commits to this
document"*. That is the single most damaging false statement this page could
make -- it accuses genuine evidence of being unanchored because of a network
problem. It is now a distinct *"could not read the chain"* state that concludes
nothing, and the summary panel says the verification is incomplete rather than
failed. Found by running the page against a local chain whose multicall
contract was absent.

### 3. `diff_hash` is now checked against the repository, in the browser

This was the previous session's stated top blocker: the binding between the
bundle and the actual code rested on the backend having honestly recorded what
it sent to the models.

- `frontend/src/lib/github.ts` re-derives `source.diff_hash` from the public
  GitHub API using the same normalization as
  `backend/app/services/source_fingerprint.py`.
- `frontend/src/components/review/SourceCheck.tsx` renders it as Step 3 on the
  verify page. It is opt-in: it discloses the pull request to GitHub, and
  anonymous requests are rate limited.
- Two outcomes are refusals rather than verdicts, so an ordinary situation is
  never reported as tampering: the pull request having moved on since the
  review, and an analysis that was truncated by the server's character budget.
- Pinned across languages by `backend/tests/fixtures/diff_vectors.json`, with
  `frontend/scripts/check-diff.mjs` added to `npm test` and to CI. Confirmed to
  fire: removing the sort from the TypeScript normalization fails one vector.
- Verified live against a real public pull request
  (`octocat/Hello-World#2846`), ingested through the real GitHub API with the
  models stubbed: the browser recomputed the committed diff hash exactly.

### 4. Two real cross-language canonicalization divergences

Both would have produced a bundle the browser and the server hash differently.

- **Astral key ordering.** JavaScript's default sort compares UTF-16 code
  units, so an emoji sorted *before* `U+FFFF`; Python sorts by code point and
  places it after. `canonical.ts` now sorts by code point.
- **Large integers.** `String(1e21)` is `"1e+21"` in JavaScript and
  `1000000000000000000000` in Python. Both implementations now reject integers
  outside `|n| <= 2^53 - 1` at construction time, as they already rejected
  floats.

Schema-version packing was strict on one side and lenient on the other in both
directions (`int(" 1 ")` parses in Python, `Number("")` is `0` in JavaScript);
both now require digits only. New golden vectors cover all of it.

### 5. GitHub failures no longer surface as 500s

A network failure, a timeout, a non-JSON body, a 5xx, a payload without commit
SHAs, and a file entry without a filename each raised out of
`fetch_pr_info` uncaught. All are now `GitHubError`, which the API returns as a
400 with a sentence a person can act on. Nine tests cover them.

### 6. End-to-end suite across all three languages

`contracts/test/EndToEnd.test.js` consumes a bundle the backend actually
produced (`backend/tests/gen_e2e_fixture.py`, models stubbed and GitHub
mocked), re-implements canonicalization and commitment derivation a third time
inside the test file, anchors it on a local chain, verifies it field by field
as a third party would, and checks that ten different single-field edits each
fail the lookup. `backend/tests/test_e2e_fixture.py` keeps the frozen fixture
honest so it cannot silently go stale.

### 7. Smaller fixes

- The WalletConnect project id was hardcoded in `wagmi.ts` as a fallback --
  one developer's account that every other deployment would have used. It is
  now read from the environment only, with an injected-wallet-only
  configuration when it is absent, so the app starts on a clean checkout.
- `Settings.max_request_bytes` was defined and never enforced; `/api/verify`
  canonicalizes whatever it is handed. Now a middleware returns 413.
- `frontend/.env.example` was matched by `.env*` in `.gitignore` and therefore
  untracked; a fresh clone had no template.
- The client sent `Content-Type: application/json` on GET requests, forcing a
  CORS preflight before every read. `CORS_ORIGINS` now also lists
  `127.0.0.1:3000`, which a browser treats as a different origin from
  `localhost:3000`.
- The dashboard read `criticalRisk` from the contract and never displayed it.
- Anchoring twice produced an opaque revert; the panel now reads `exists` first
  and says the evidence is already anchored.
- The landing page claimed hashing ensures results "can never be tampered
  with". Hashing makes tampering *detectable*; the page was rewritten around
  what each layer actually proves and what it does not.

## Session 2026-09-07 (second pass) — the demo path

The first pass rebuilt the interface. This one made the demonstration itself a
feature rather than an instruction.

### 1. The tamper test is now a button

`frontend/src/components/verify/TamperPanel.tsx` offers four deterministic,
local edits -- downgrade the headline risk, lower a reviewer's score, claim the
reviewers agreed, point at a different commit -- and a restore. Each rewrites
one named field in the document already in the textarea. Nothing is sent
anywhere and no transaction is submitted; the verification result that follows
is the page's ordinary one, not a demo path.

### 2. Failure now says *what* changed

`frontend/src/lib/evidenceDiff.ts` diffs the edited document against the one the
API issued and names every differing field, its old and new value, and which
commitments the change breaks -- the evidence hash always, plus the specific
on-chain commitment where one applies (risk score, consensus enum, source
commit, and so on). "The hash changed" is true but useless; a hash is one-way,
so the explanation has to come from holding both documents, which is exactly
the situation after loading a review by id.

### 3. The provenance chain

`frontend/src/components/verify/ProvenanceChain.tsx` lists what the evidence
actually binds together, grouped Source → Review → Evidence → Attestation, with
the values themselves rather than a green tick: repository, PR, both commits,
diff hash, scope; each reviewer's provider, model, risk and review hash; the
consensus method and score; schema, timestamp and evidence hash; and the
attesting wallet, network, block time and on-chain hash. A reader who cannot
see the values is being asked to trust a tick, which is the thing this product
exists not to ask for.

### 4. A pending state that does not lie

While a re-hash is in flight the page previously fell back to "not run" and
"not anchored" -- briefly asserting something false, and doing it in exactly the
moment the tamper test creates. Steps 2 and 3 and the headline now report
"recomputing" until the new hash exists.

### 5. The analysis no longer runs through a server-state library

Canonicalizing and hashing the pasted document is pure local computation, and
React Query brought network semantics to it: retries, offline pausing, and
cancellation on key change. It is now a plain cancellable effect that only
applies a result to the text it was computed from. This also removes a real
edge: `networkMode` pauses queries when the browser reports itself offline,
which would have broken the documented "verify with the backend switched off"
claim.

Two smaller fixes found while doing it: a local named `document` shadowed the
global inside the analysis closure, and a hash-shortening helper used
`slice(-0)`, which returns the whole string -- so every "shortened" base and
head commit rendered twice over.

### 6. `npm run check:tamper`

The demonstration is now asserted without a browser. `frontend/scripts/check-tamper.mjs`
runs the four tamper edits over the real backend-produced fixture and checks
that each changes the evidence hash, produces exactly one diff entry at the
expected path, and names the commitments the UI claims it breaks -- plus two
negative cases: an identical document reports no changes, and reordering keys
changes neither the hash nor the diff. Wired into `npm test` and CI.

### 7. Claim hygiene

The page metadata and the README headline still read "Blockchain proves the
review", which is the exact ambiguity the rest of the product spends its effort
avoiding. Both now lead with what is actually true: *AI reviews the code; you
can verify exactly what was reviewed.* The README opens with the distinction
and a demo walkthrough that starts with the failure case.

## Test results

All run in this session, from a clean tree.

```
backend:    .venv/bin/python -m pytest -q          201 passed
contracts:  npx hardhat test                        46 passing
frontend:   npm test                                typecheck + 16 canonicalization
                                                    + 13 commitment + 6 diff
                                                    + 7 tamper + ABI/call-site
                                                    checks, all passing
frontend:   npm run lint                            clean
frontend:   npm run build                           5 routes, compiled successfully
```

Additionally exercised in a browser against a local Hardhat chain and a seeded
backend, with no credentials of any kind: a review ran through both reviewer
cards, the consensus panel and the findings grouping; the evidence panel
recomputed its own hash; an attestation was anchored and then verified
field-by-field on the verify page; editing one character of the bundle flipped
both steps to failure; and Step 3 matched the committed diff hash against a
real public pull request fetched from api.github.com.

Each new guard was verified to actually fail on the defect it targets, rather
than assumed to work:

| Guard | Injected defect | Result |
| --- | --- | --- |
| `check:commitments` | TS repository commitment altered | 6 vectors failed |
| `test_independence.py` | `prior=review_a` passed to reviewer B | 2 tests failed |
| `check:abi` | `risk_score`/`reviewer_count` transposed | reported both positions |

## Remaining blockers

1. **No contract deployed to Sepolia.** `contract_address` / 
   `NEXT_PUBLIC_CONTRACT_ADDRESS` are unset, so no anchoring or on-chain
   verification has been exercised against a live chain — only against Hardhat.
   Deploying needs a funded Sepolia key, which this session does not have.
   `contracts/scripts/deploy.js` is ready. Until then the UI correctly reports
   "no registry configured" rather than implying an anchor happened.
2. **No AI credentials configured.** `ANTHROPIC_API_KEY` / `GOOGLE_AI_API_KEY`
   are unset, so no real model response has been round-tripped through schema
   validation. The provider layer raises rather than fabricating, and `/health`
   reports the absence honestly. The stubs in `tests/conftest.py` are
   unreachable from production code.
3. **The diff check cannot cover every bundle.** Step 3 on the verify page now
   re-derives `diff_hash` from GitHub in the browser, which closes the loop for
   the ordinary case. It cannot complete for a pull request whose head has moved
   since the review, or for a truncated analysis whose file subset was chosen by
   a server-side character budget. Both are reported as refusals rather than
   failures, but for those bundles the binding to the repository still rests on
   the backend's record.
4. **No rate limiting.** The body-size ceiling is enforced; request rate is not.
   A public deployment would need it.

## Demo script

Two to three minutes, in the order the product builds its claim.

1. **`/review`** — paste a public pull request URL, fetch it. Point at the
   repository, the base→head range and the file count: *this* is what the
   reviewers were shown.
2. Run the reviewers. While they run, say what is happening: two models read
   the same diff, and the second never sees the first's conclusions.
3. **Consensus** — the agreement score, and where the two reviewers differ.
   Disagreement is the interesting case, not a defect.
4. **Evidence** — one canonical document, hashed. Note that the browser
   recomputed the hash itself and it matched the server's.
5. **Blockchain proof** — anchor the 32-byte commitment from a wallet. Nothing
   but the commitment goes on chain.
6. **`/verify`** — the provenance chain and five checks pass; the attestation is
   compared field by field.
7. **Press a tamper button.** One field changes; the page names the field, the
   old and new value, and which commitments it breaks; every check flips. Press
   restore and it comes back.

The last step is the point of the product: the failure is as legible as the
success.

## Next highest-priority task

**Deploy the registry to Sepolia and run one real anchor and verification**
(blocker 1).

Everything else has been exercised. The contract is tested, and the full loop --
anchor, look up by evidence hash, compare every committed field, detect a
single-character edit -- has been run end to end against a local chain from the
real UI. What has never happened is a transaction signed by a real wallet on a
public network, which is also the only part a hackathon audience can check for
themselves afterwards.

It needs a funded Sepolia key. `contracts/scripts/deploy.js` is ready and prints
the address to put in `NEXT_PUBLIC_CONTRACT_ADDRESS`. Until then the UI reports
"no registry configured" rather than implying an anchor happened.

After that: a real model round-trip (blocker 2), which needs an API key.
