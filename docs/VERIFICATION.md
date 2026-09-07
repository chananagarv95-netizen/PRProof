# Verifying PRProof evidence

This document is the reproduction procedure for a PRProof evidence bundle. It
is written for someone who does not trust the PRProof backend, the frontend, or
the person who handed them the file.

Everything below can be done with an evidence bundle JSON file, a SHA-256
implementation, and any Ethereum RPC endpoint. The PRProof API is not involved
at any step and does not need to be running.

## What a passing verification proves

Precisely this:

> A particular Ethereum address submitted a commitment to *this exact document*
> at a particular block time, and the document has not changed since.

And, because an attestation stores more than the evidence hash:

> The repository, pull request number, reviewed commit range, risk score,
> reviewer count and consensus outcome recorded on chain are the ones this
> document states.

## What it does not prove

- **Not** that the review is correct. Two language models read a diff. They can
  both be wrong, and a STRONG consensus between two wrong reviews is still two
  wrong reviews.
- **Not** that the submitter is trustworthy. Anyone may attest to anything.
  The chain records *who* said it and *when*, not whether they were right.
- **Not** that any test was run. PRProof performs static review only and never
  executes repository code; `test_assessment.status` is `NOT_EXECUTED`.
- **Not** that the diff reviewed is the diff that merged. The bundle commits to
  a `head_commit`; check that SHA against the repository yourself.

## Step 1 — Canonicalize

The hash is taken over a canonical serialization, not over the file's bytes, so
reformatting the JSON does not change the result. The rules are deliberately
narrow so that independent implementations agree:

1. Object keys sorted by Unicode code point.
2. No insignificant whitespace: separators are `,` and `:`.
3. UTF-8 output, **not** ASCII-escaped.
4. No floats anywhere. Fractions are carried as integers (agreement is in basis
   points: `6800` means 68.00%). Floats are rejected at construction time
   because shortest-representation rules differ between runtimes.
5. Integers in plain decimal form, and only integers that both runtimes render
   identically: `|n| <= 2^53 - 1`. Python prints `10**21` as twenty-two digits
   while JavaScript prints `1e+21`, so values outside that range are rejected
   at construction time rather than hashed into something a verifier cannot
   reproduce. Nothing in an evidence bundle needs a number that large.

Two details bite independent implementers:

- **Key order is by code point, not by UTF-16 code unit.** JavaScript's default
  `Array.prototype.sort` compares code units, which places an astral character
  (a surrogate pair beginning `0xD83D`) *before* `U+FFFF`; Python places it
  after. Sort by code point.
- **`JSON.parse` will not round-trip a large integer.** This is the other half
  of rule 5, and the reason the rule exists.

In Python:

```python
json.dumps(document, sort_keys=True, separators=(",", ":"),
           ensure_ascii=False, allow_nan=False)
```

In JavaScript, `JSON.stringify` escapes exactly the same character set, so
serializing with sorted keys and no whitespace yields identical bytes.

Reference implementations: `backend/app/services/canonical.py` and
`frontend/src/lib/canonical.ts`. They are pinned to each other by
`backend/tests/fixtures/canonical_vectors.json`, which both
`backend/tests/test_cross_language.py` and `frontend/scripts/check-canonical.mjs`
assert against in CI.

## Step 2 — Hash

```
evidence_hash = "0x" + sha256(canonical_json(bundle).encode("utf-8")).hexdigest()
```

SHA-256 is already 32 bytes, so this digest *is* the `bytes32` stored on chain.
Nothing is truncated and nothing is re-hashed.

From a shell, given a bundle already in canonical form:

```sh
python3 -c 'import json,sys;print(json.dumps(json.load(sys.stdin),sort_keys=True,separators=(",",":"),ensure_ascii=False),end="")' \
  < evidence.json | shasum -a 256
```

## Step 3 — Find the attestation on chain

Call `getAttestationsByEvidence(bytes32 evidenceHash)` on the PRProofRegistry
contract. It returns every attestation id anchored for that hash.

This lookup is keyed on the evidence hash rather than on an attestation id
**on purpose**. An attestation id is derived from a review id that only the
PRProof backend holds; keying the search on it would make verification depend
on that server. Keyed on a hash you computed yourself, it does not.

- An empty array means no attestation commits to this exact document. Either it
  was never anchored, or it was modified after anchoring.
- A non-empty array gives you one or more ids. The same evidence may legitimately
  be anchored more than once — by a second wallet, or after a failed transaction.

Then call `getAttestation(bytes32 attestationId)` for each id.

## Step 4 — Check the other committed fields

Matching the evidence hash alone is weaker than it looks: it says a 32-byte
value equals another 32-byte value, and nothing about whether that commitment
describes this pull request. Recompute the rest from the bundle and compare:

| Attestation field  | Recompute from the bundle as                                                          |
| ------------------ | ------------------------------------------------------------------------------------- |
| `repositoryHash`   | `sha256(canonical_json({"repository": source.repository}))`                             |
| `pullRequestHash`  | `sha256(canonical_json({"repository": …, "pull_request": source.pull_request}))`         |
| `sourceCommitHash` | `sha256(canonical_json({"base": source.base_commit, "head": source.head_commit}))`       |
| `evidenceHash`     | the hash from step 2                                                                    |
| `riskScore`        | the highest `risk_score` across `reviews`                                               |
| `reviewerCount`    | `len(reviews)`                                                                          |
| `consensus`        | `consensus.verdict` mapped through `{SINGLE_REVIEWER:0, STRONG:1, PARTIAL:2, DISAGREEMENT:3}` |
| `agreementBps`     | `consensus.agreement_bps`, or `0` when no consensus was computed                        |
| `evidenceVersion`  | `schema_version` packed as `major * 100 + minor` (`"1.0"` → `100`)                       |

Reference implementations: `backend/app/services/commitments.py` and
`frontend/src/lib/commitments.ts`, pinned to each other by
`backend/tests/fixtures/commitment_vectors.json`.

An unrecognised consensus verdict maps to `0` (SINGLE), never to a stronger
claim — a future verdict string must not be readable as STRONG by one
implementation and SINGLE by another.

## Step 5 — Check the source binding

The bundle commits to the *input* side of the review, not only its output.
`source.diff_hash` is:

```
sha256(canonical_json([
  {"filename": f.filename, "status": f.status, "patch": f.patch}
  for f in files sorted by filename
]))
```

Files with no textual diff (binary, or omitted by GitHub) appear with
`"patch": null`, so their presence is still committed to. `source.source_hash`
covers the whole source descriptor with `source_hash` itself removed.

If you have access to the repository, fetch the diff between `base_commit` and
`head_commit` and recompute `diff_hash`. That closes the loop: without it, an
evidence bundle proves a review of *some* diff, not of *this* PR's diff.

The `/verify` page does this for you, as **Step 3**, using the public GitHub API
from your own browser with no token and no PRProof involvement. It is opt-in: it
discloses which pull request you are examining to GitHub, and anonymous requests
are limited to sixty an hour, so it runs only when you ask for it. Two of its
answers are refusals rather than verdicts, deliberately:

- **The pull request has moved on.** Someone pushed after the review, so the
  diff for the reviewed `head_commit` cannot be read back from the pull
  request's current state. That is ordinary, and it is not tampering.
- **The analysis was truncated.** The bundle committed to a subset of files
  chosen by a server-side character budget, which cannot be reconstructed from
  the file list alone. `analysis_scope` records the truncation; this particular
  check simply cannot be completed for it.

The browser's normalization is pinned to the backend's by
`backend/tests/fixtures/diff_vectors.json`, asserted by
`backend/tests/test_source_fingerprint.py` and
`frontend/scripts/check-diff.mjs`. A divergence there would report genuine
bundles as not matching their repository, which is a worse failure than having
no check at all.

Check `source.analysis_scope` too. When `truncated` is `true`, only
`files_analyzed` of `files_in_pr` files were placed in front of the models, and
`omitted_reason` says why. A truncated analysis must never be presented as a
complete one.

## Doing it in the browser

`/verify` performs steps 1–4 client-side. The bundle textarea is editable: change
one character and the recomputed hash changes, the chain lookup returns nothing,
and the page says so. The API is used only to fetch a stored bundle by id as a
convenience — save the bundle to a file, stop the backend, reload the page and
paste it in, and the result is identical.

An RPC endpoint that cannot be reached is reported as *"could not read the
chain"*, deliberately distinct from *"not anchored"*. A failed read is not a
verification result, and rendering it as one would be the single most damaging
false claim this page could make.

## The same procedure, as a test

`contracts/test/EndToEnd.test.js` runs steps 1–4 against a bundle the backend
actually produced (`contracts/test/fixtures/e2e_attestation.json`, generated by
`backend/tests/gen_e2e_fixture.py` with the models stubbed and GitHub mocked).
It re-implements canonicalization and commitment derivation a third time, in
the test file itself, deliberately independent of both the Python and the
TypeScript implementations — then anchors the bundle on a local chain, verifies
it, and checks that ten different single-field edits all fail the lookup.

If you want to convince yourself of the claims above without reading the
application code, that file is the shortest path.
