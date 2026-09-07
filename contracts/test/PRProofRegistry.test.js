const { expect } = require("chai");
const { ethers } = require("hardhat");

const H = (s) => ethers.keccak256(ethers.toUtf8Bytes(s));
const ZERO = ethers.ZeroHash;

// enum Consensus { SINGLE, STRONG, PARTIAL, DISAGREEMENT }
const C = { SINGLE: 0, STRONG: 1, PARTIAL: 2, DISAGREEMENT: 3 };

function args(over = {}) {
  return {
    attestationId: H("review-1"),
    repositoryHash: H("acme/widgets"),
    pullRequestHash: H("acme/widgets#42"),
    sourceCommitHash: H("base..head"),
    evidenceHash: H("evidence-bundle-v1"),
    riskScore: 74,
    reviewerCount: 2,
    consensus: C.PARTIAL,
    agreementBps: 6800,
    evidenceVersion: 100,
    ...over,
  };
}

const submit = (registry, o = {}) => {
  const a = args(o);
  return registry.submitAttestation(
    a.attestationId, a.repositoryHash, a.pullRequestHash, a.sourceCommitHash,
    a.evidenceHash, a.riskScore, a.reviewerCount, a.consensus,
    a.agreementBps, a.evidenceVersion
  );
};

describe("PRProofRegistry", function () {
  let registry, owner, other;

  beforeEach(async function () {
    [owner, other] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("PRProofRegistry");
    registry = await Factory.deploy();
    await registry.waitForDeployment();
  });

  describe("deployment", function () {
    it("starts empty", async function () {
      expect(await registry.attestationCount()).to.equal(0);
    });
  });

  describe("submitAttestation", function () {
    it("stores every field it was given", async function () {
      await submit(registry);
      const a = await registry.getAttestation(args().attestationId);

      expect(a.reviewer).to.equal(owner.address);
      expect(a.repositoryHash).to.equal(args().repositoryHash);
      expect(a.pullRequestHash).to.equal(args().pullRequestHash);
      expect(a.sourceCommitHash).to.equal(args().sourceCommitHash);
      expect(a.evidenceHash).to.equal(args().evidenceHash);
      expect(a.riskScore).to.equal(74);
      expect(a.reviewerCount).to.equal(2);
      expect(a.consensus).to.equal(C.PARTIAL);
      expect(a.agreementBps).to.equal(6800);
      expect(a.evidenceVersion).to.equal(100);
      expect(a.timestamp).to.be.greaterThan(0);
      expect(await registry.attestationCount()).to.equal(1);
    });

    it("emits ReviewAttested with the submitter and evidence hash", async function () {
      await expect(submit(registry))
        .to.emit(registry, "ReviewAttested")
        .withArgs(
          args().attestationId, owner.address, args().evidenceHash,
          args().repositoryHash, args().pullRequestHash, args().sourceCommitHash,
          74, C.PARTIAL, 6800, (t) => t > 0
        );
    });

    it("records the caller as the reviewer, not an arbitrary address", async function () {
      await submit(registry.connect(other));
      const a = await registry.getAttestation(args().attestationId);
      expect(a.reviewer).to.equal(other.address);
    });

    it("rejects a duplicate attestation id", async function () {
      await submit(registry);
      await expect(submit(registry))
        .to.be.revertedWithCustomError(registry, "AttestationExists");
    });

    it("rejects a duplicate id even from a different wallet", async function () {
      await submit(registry);
      await expect(submit(registry.connect(other)))
        .to.be.revertedWithCustomError(registry, "AttestationExists");
    });

    it("rejects a risk score above 100", async function () {
      await expect(submit(registry, { riskScore: 101 }))
        .to.be.revertedWithCustomError(registry, "RiskScoreOutOfRange");
    });

    it("accepts the risk score boundaries", async function () {
      await submit(registry, { riskScore: 0, attestationId: H("r0") });
      await submit(registry, { riskScore: 100, attestationId: H("r100") });
      expect(await registry.attestationCount()).to.equal(2);
    });

    it("rejects an agreement score above 10000 bps", async function () {
      await expect(submit(registry, { agreementBps: 10001 }))
        .to.be.revertedWithCustomError(registry, "AgreementOutOfRange");
    });

    it("rejects zero reviewers", async function () {
      await expect(submit(registry, { reviewerCount: 0 }))
        .to.be.revertedWithCustomError(registry, "NoReviewers");
    });

    for (const field of ["attestationId", "repositoryHash", "pullRequestHash",
                         "sourceCommitHash", "evidenceHash"]) {
      it(`rejects a zero ${field}`, async function () {
        await expect(submit(registry, { [field]: ZERO }))
          .to.be.revertedWithCustomError(registry, "ZeroHash");
      });
    }
    it("rejects a consensus value the enum does not define", async function () {
      // A four would be a value no verifier could interpret, and Solidity
      // rejects it at the ABI boundary. Asserted so a widened enum has to be a
      // deliberate change to the contract rather than an accident.
      await expect(submit(registry, { consensus: 4 })).to.be.reverted;
    });

    it("accepts the agreement and reviewer boundaries", async function () {
      await submit(registry, { attestationId: H("bps-0"), agreementBps: 0 });
      await submit(registry, { attestationId: H("bps-max"), agreementBps: 10000 });
      await submit(registry, { attestationId: H("rev-max"), reviewerCount: 255 });
      expect(await registry.attestationCount()).to.equal(3);
    });

    it("counts attestations across different submitters", async function () {
      await submit(registry, { attestationId: H("c1") });
      await submit(registry.connect(other), { attestationId: H("c2") });
      expect(await registry.attestationCount()).to.equal(2);
    });

    it("reports existence before and after anchoring", async function () {
      expect(await registry.exists(args().attestationId)).to.equal(false);
      await submit(registry);
      expect(await registry.exists(args().attestationId)).to.equal(true);
    });
  });

  describe("verifyEvidence", function () {
    it("returns true only for the exact anchored hash", async function () {
      await submit(registry);
      expect(await registry.verifyEvidence(args().attestationId, args().evidenceHash)).to.be.true;
    });

    it("returns false when the evidence differs by one bit", async function () {
      await submit(registry);
      const tampered = H("evidence-bundle-v1-TAMPERED");
      expect(await registry.verifyEvidence(args().attestationId, tampered)).to.be.false;
    });

    it("returns false for an id that was never anchored", async function () {
      expect(await registry.verifyEvidence(H("never"), args().evidenceHash)).to.be.false;
      expect(await registry.exists(H("never"))).to.be.false;
    });
  });

  describe("lookups", function () {
    it("finds attestations by evidence hash", async function () {
      await submit(registry, { attestationId: H("a1") });
      await submit(registry.connect(other), { attestationId: H("a2") });

      const ids = await registry.getAttestationsByEvidence(args().evidenceHash);
      expect(ids).to.have.lengthOf(2);
      expect(ids).to.include(H("a1"));
      expect(ids).to.include(H("a2"));
    });

    it("paginates reviewer history", async function () {
      for (let i = 0; i < 5; i++) {
        await submit(registry, { attestationId: H(`page-${i}`) });
      }
      expect(await registry.getReviewerAttestationCount(owner.address)).to.equal(5);
      expect(await registry.getReviewerAttestations(owner.address, 0, 2)).to.have.lengthOf(2);
      expect(await registry.getReviewerAttestations(owner.address, 4, 10)).to.have.lengthOf(1);
      expect(await registry.getReviewerAttestations(owner.address, 99, 10)).to.have.lengthOf(0);
    });

    it("reverts when reading an unknown attestation", async function () {
      await expect(registry.getAttestation(H("nope")))
        .to.be.revertedWithCustomError(registry, "UnknownAttestation");
    });
  });

  describe("getReviewerStats", function () {
    it("bands risk scores and counts disagreements", async function () {
      await submit(registry, { attestationId: H("s1"), riskScore: 10 });   // low
      await submit(registry, { attestationId: H("s2"), riskScore: 40 });   // medium
      await submit(registry, { attestationId: H("s3"), riskScore: 70 });   // high
      await submit(registry, { attestationId: H("s4"), riskScore: 95 });   // critical
      await submit(registry, {
        attestationId: H("s5"), riskScore: 90, consensus: C.DISAGREEMENT,
      });

      const s = await registry.getReviewerStats(owner.address);
      expect(s.total).to.equal(5);
      expect(s.lowRisk).to.equal(1);
      expect(s.mediumRisk).to.equal(1);
      expect(s.highRisk).to.equal(1);
      expect(s.criticalRisk).to.equal(2);
      expect(s.disagreements).to.equal(1);
    });

    it("is empty for an address that has never attested", async function () {
      const s = await registry.getReviewerStats(other.address);
      expect(s.total).to.equal(0);
    });

    it("separates reviewers", async function () {
      await submit(registry, { attestationId: H("m1") });
      await submit(registry.connect(other), { attestationId: H("m2") });
      expect((await registry.getReviewerStats(owner.address)).total).to.equal(1);
      expect((await registry.getReviewerStats(other.address)).total).to.equal(1);
    });
  });
});
