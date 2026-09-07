/**
 * The whole loop, on a local chain, with no credentials of any kind.
 *
 * test/fixtures/e2e_attestation.json is produced by driving the real backend
 * (GitHub mocked, the models stubbed, every other layer genuine) -- see
 * backend/tests/gen_e2e_fixture.py. The `onchain` block in it is byte for byte
 * what the API would hand a wallet.
 *
 * The other contract tests check the registry against values written by hand
 * in the same file, which cannot catch a disagreement between the server and
 * the chain. This one anchors what the server actually derived, reads it back,
 * and re-derives the same commitments here in JavaScript from nothing but the
 * evidence bundle -- the exact position a third-party verifier is in.
 */
const { expect } = require("chai");
const { ethers } = require("hardhat");
const crypto = require("node:crypto");
const fixture = require("./fixtures/e2e_attestation.json");

// A local re-implementation of the canonical form, kept deliberately tiny and
// independent of both the backend and frontend/src/lib/canonical.ts. If all
// three agree, the rule is the rule, not one implementation's habit.
function canonicalJson(value) {
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error("unsafe number: " + value);
    return String(value);
  }
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const keys = Object.keys(value).sort((a, b) => {
    const ca = Array.from(a);
    const cb = Array.from(b);
    for (let i = 0; i < Math.min(ca.length, cb.length); i++) {
      const d = ca[i].codePointAt(0) - cb[i].codePointAt(0);
      if (d !== 0) return d;
    }
    return ca.length - cb.length;
  });
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
}

const sha256 = (text) =>
  "0x" + crypto.createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");

const hashDoc = (doc) => sha256(canonicalJson(doc));

const CONSENSUS_ENUM = { SINGLE_REVIEWER: 0, STRONG: 1, PARTIAL: 2, DISAGREEMENT: 3 };

/** Everything an attestation stores, recomputed from the bundle alone. */
function deriveFromBundle(bundle) {
  const s = bundle.source;
  return {
    repositoryHash: hashDoc({ repository: s.repository }),
    pullRequestHash: hashDoc({ repository: s.repository, pull_request: s.pull_request }),
    sourceCommitHash: hashDoc({ base: s.base_commit, head: s.head_commit }),
    evidenceHash: hashDoc(bundle),
    riskScore: Math.max(...bundle.reviews.map((r) => r.risk_score)),
    reviewerCount: bundle.reviews.length,
    consensus: CONSENSUS_ENUM[bundle.consensus?.verdict] ?? 0,
    agreementBps: bundle.consensus?.agreement_bps ?? 0,
    evidenceVersion:
      Number(bundle.schema_version.split(".")[0]) * 100 +
      Number(bundle.schema_version.split(".")[1] ?? 0),
  };
}

const argsFrom = (onchain) => [
  onchain.attestation_id,
  onchain.repository_hash,
  onchain.pull_request_hash,
  onchain.source_commit_hash,
  onchain.evidence_hash,
  onchain.risk_score,
  onchain.reviewer_count,
  onchain.consensus,
  onchain.agreement_bps,
  onchain.evidence_version,
];

describe("end to end: a backend-produced bundle, anchored and verified", function () {
  let registry, attester, thirdParty;

  beforeEach(async function () {
    [attester, thirdParty] = await ethers.getSigners();
    registry = await (await ethers.getContractFactory("PRProofRegistry")).deploy();
    await registry.waitForDeployment();
  });

  describe("the fixture itself", function () {
    it("hashes to the value the backend published", function () {
      // If this fails, the backend and this file disagree about the canonical
      // form, and every downstream comparison would be meaningless.
      expect(hashDoc(fixture.evidence)).to.equal(fixture.evidence_hash);
    });

    it("is the same document as the canonical JSON the API returned", function () {
      expect(canonicalJson(fixture.evidence)).to.equal(fixture.evidence_canonical_json);
    });

    it("carries commitments this file re-derives independently", function () {
      const d = deriveFromBundle(fixture.evidence);
      expect(d.repositoryHash).to.equal(fixture.onchain.repository_hash);
      expect(d.pullRequestHash).to.equal(fixture.onchain.pull_request_hash);
      expect(d.sourceCommitHash).to.equal(fixture.onchain.source_commit_hash);
      expect(d.evidenceHash).to.equal(fixture.onchain.evidence_hash);
      expect(d.riskScore).to.equal(fixture.onchain.risk_score);
      expect(d.reviewerCount).to.equal(fixture.onchain.reviewer_count);
      expect(d.consensus).to.equal(fixture.onchain.consensus);
      expect(d.agreementBps).to.equal(fixture.onchain.agreement_bps);
      expect(d.evidenceVersion).to.equal(fixture.onchain.evidence_version);
    });

    it("contains no source code, review prose or credentials", function () {
      const text = JSON.stringify(fixture.evidence);
      expect(text).to.not.include("@@");          // no diff hunks
      expect(text).to.not.include("sk-");         // no API keys
      expect(text).to.not.match(/"summary"/);     // no review bodies
    });
  });

  describe("anchoring the real argument set", function () {
    it("stores exactly what the backend derived", async function () {
      await registry.submitAttestation(...argsFrom(fixture.onchain));

      const a = await registry.getAttestation(fixture.onchain.attestation_id);
      expect(a.reviewer).to.equal(attester.address);
      expect(a.evidenceHash).to.equal(fixture.onchain.evidence_hash);
      expect(a.repositoryHash).to.equal(fixture.onchain.repository_hash);
      expect(a.pullRequestHash).to.equal(fixture.onchain.pull_request_hash);
      expect(a.sourceCommitHash).to.equal(fixture.onchain.source_commit_hash);
      expect(a.riskScore).to.equal(fixture.onchain.risk_score);
      expect(a.reviewerCount).to.equal(fixture.onchain.reviewer_count);
      expect(a.consensus).to.equal(fixture.onchain.consensus);
      expect(a.agreementBps).to.equal(fixture.onchain.agreement_bps);
      expect(a.evidenceVersion).to.equal(fixture.onchain.evidence_version);
    });

    it("lets a third party verify from the bundle alone, without the review id", async function () {
      await registry.submitAttestation(...argsFrom(fixture.onchain));

      // The verifier's position: a JSON file and an RPC endpoint. No review id,
      // no attestation id, no PRProof API.
      const derived = deriveFromBundle(fixture.evidence);
      const found = await registry
        .connect(thirdParty)
        .getAttestationsByEvidence(derived.evidenceHash);
      expect(found.length).to.equal(1);

      const a = await registry.connect(thirdParty).getAttestation(found[0]);
      for (const [field, expected] of Object.entries(derived)) {
        expect(a[field], field).to.equal(expected);
      }
    });
  });

  describe("tamper detection", function () {
    const tamperCases = [
      ["the headline risk", (b) => { b.final_risk = "LOW"; }],
      ["a reviewer's score", (b) => { b.reviews[0].risk_score = 5; }],
      ["a review hash", (b) => { b.reviews[0].review_hash = "0x" + "9".repeat(64); }],
      ["the consensus verdict", (b) => { b.consensus.verdict = "STRONG"; }],
      ["the agreement score", (b) => { b.consensus.agreement_bps += 1; }],
      ["the reviewed head commit", (b) => { b.source.head_commit = "9".repeat(40); }],
      ["the diff hash", (b) => { b.source.diff_hash = "0x" + "8".repeat(64); }],
      ["the repository", (b) => { b.source.repository = "attacker/widgets"; }],
      ["the analysis scope", (b) => { b.source.analysis_scope.truncated = true; }],
      ["a single character of the timestamp", (b) => {
        b.created_at = b.created_at.replace("Z", "z");
      }],
    ];

    for (const [what, tamper] of tamperCases) {
      it(`fails the on-chain lookup when ${what} is changed`, async function () {
        await registry.submitAttestation(...argsFrom(fixture.onchain));

        const modified = JSON.parse(JSON.stringify(fixture.evidence));
        tamper(modified);
        const modifiedHash = hashDoc(modified);

        expect(modifiedHash).to.not.equal(fixture.evidence_hash);
        // The search a verifier actually performs finds nothing...
        expect((await registry.getAttestationsByEvidence(modifiedHash)).length).to.equal(0);
        // ...and the direct check against the known attestation says no.
        expect(
          await registry.verifyEvidence(fixture.onchain.attestation_id, modifiedHash)
        ).to.equal(false);
      });
    }

    it("still verifies the untouched bundle after all of that", async function () {
      await registry.submitAttestation(...argsFrom(fixture.onchain));
      expect(
        await registry.verifyEvidence(
          fixture.onchain.attestation_id,
          hashDoc(fixture.evidence)
        )
      ).to.equal(true);
    });

    it("catches an attestation that anchors a different repository", async function () {
      // The attacker anchors the genuine evidence hash but lies about which
      // repository it describes. Comparing only the evidence hash would pass;
      // comparing every committed field does not.
      const lying = { ...fixture.onchain, repository_hash: "0x" + "7".repeat(64) };
      await registry.submitAttestation(...argsFrom(lying));

      const derived = deriveFromBundle(fixture.evidence);
      const ids = await registry.getAttestationsByEvidence(derived.evidenceHash);
      const a = await registry.getAttestation(ids[0]);

      expect(a.evidenceHash).to.equal(derived.evidenceHash); // matches...
      expect(a.repositoryHash).to.not.equal(derived.repositoryHash); // ...but lies
    });
  });
});
