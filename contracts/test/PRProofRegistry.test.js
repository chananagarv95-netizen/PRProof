const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");
const { expect } = require("chai");
const hre = require("hardhat");

describe("PRProofRegistry", function () {
  async function deployRegistryFixture() {
    const [owner, otherAccount] = await hre.ethers.getSigners();
    const PRProofRegistry = await hre.ethers.getContractFactory("PRProofRegistry");
    const registry = await PRProofRegistry.deploy();
    return { registry, owner, otherAccount };
  }

  function generateHashes() {
    return {
      reviewId: hre.ethers.keccak256(hre.ethers.toUtf8Bytes("reviewId1")),
      repoHash: hre.ethers.keccak256(hre.ethers.toUtf8Bytes("repo")),
      prHash: hre.ethers.keccak256(hre.ethers.toUtf8Bytes("pr")),
      reviewHash: hre.ethers.keccak256(hre.ethers.toUtf8Bytes("content"))
    };
  }

  describe("Deployment", function () {
    it("Should start with 0 reviewCount", async function () {
      const { registry } = await loadFixture(deployRegistryFixture);
      expect(await registry.reviewCount()).to.equal(0);
    });
  });

  describe("Submit Review", function () {
    it("Should submit and retrieve a valid review", async function () {
      const { registry, owner } = await loadFixture(deployRegistryFixture);
      const h = generateHashes();

      await expect(registry.submitReview(h.reviewId, h.repoHash, h.prHash, h.reviewHash, 50))
        .to.emit(registry, "ReviewSubmitted")
        .withArgs(h.reviewId, owner.address, h.repoHash, h.prHash, h.reviewHash, 50, (v) => v > 0);
      
      expect(await registry.reviewCount()).to.equal(1);
      
      const review = await registry.getReview(h.reviewId);
      expect(review.reviewer).to.equal(owner.address);
      expect(review.riskScore).to.equal(50);
      expect(review.exists).to.equal(true);
    });

    it("Should revert on invalid riskScore", async function () {
      const { registry } = await loadFixture(deployRegistryFixture);
      const h = generateHashes();
      await expect(registry.submitReview(h.reviewId, h.repoHash, h.prHash, h.reviewHash, 101))
        .to.be.revertedWith("Risk score must be 0-100");
    });

    it("Should revert on duplicate reviewId", async function () {
      const { registry } = await loadFixture(deployRegistryFixture);
      const h = generateHashes();
      await registry.submitReview(h.reviewId, h.repoHash, h.prHash, h.reviewHash, 50);
      await expect(registry.submitReview(h.reviewId, h.repoHash, h.prHash, h.reviewHash, 50))
        .to.be.revertedWith("Review already exists");
    });

    it("Should revert on zero hashes", async function () {
      const { registry } = await loadFixture(deployRegistryFixture);
      const h = generateHashes();
      const zero = hre.ethers.ZeroHash;
      await expect(registry.submitReview(zero, h.repoHash, h.prHash, h.reviewHash, 50))
        .to.be.revertedWith("Invalid reviewId");
      await expect(registry.submitReview(h.reviewId, zero, h.prHash, h.reviewHash, 50))
        .to.be.revertedWith("Invalid repoHash");
      await expect(registry.submitReview(h.reviewId, h.repoHash, zero, h.reviewHash, 50))
        .to.be.revertedWith("Invalid prHash");
      await expect(registry.submitReview(h.reviewId, h.repoHash, h.prHash, zero, 50))
        .to.be.revertedWith("Invalid reviewHash");
    });
  });

  describe("Reviewer Tracking & Stats", function () {
    it("Should track reviews by reviewer and categorize stats correctly", async function () {
      const { registry, owner } = await loadFixture(deployRegistryFixture);
      const r1 = hre.ethers.keccak256(hre.ethers.toUtf8Bytes("r1"));
      const r2 = hre.ethers.keccak256(hre.ethers.toUtf8Bytes("r2"));
      const r3 = hre.ethers.keccak256(hre.ethers.toUtf8Bytes("r3"));
      const r4 = hre.ethers.keccak256(hre.ethers.toUtf8Bytes("r4"));
      const dummy = hre.ethers.keccak256(hre.ethers.toUtf8Bytes("dummy"));

      // 0, 33 (Low), 34, 66 (Medium), 67, 100 (High)
      await registry.submitReview(r1, dummy, dummy, dummy, 33);
      await registry.submitReview(r2, dummy, dummy, dummy, 66);
      await registry.submitReview(r3, dummy, dummy, dummy, 100);
      await registry.submitReview(r4, dummy, dummy, dummy, 0);

      const history = await registry.getReviewsByReviewer(owner.address);
      expect(history.length).to.equal(4);
      expect(history[0]).to.equal(r1);

      const stats = await registry.getReviewerStats(owner.address);
      expect(stats.total).to.equal(4);
      expect(stats.lowRisk).to.equal(2); // 33, 0
      expect(stats.mediumRisk).to.equal(1); // 66
      expect(stats.highRisk).to.equal(1); // 100
    });
  });

  describe("Verify Review", function () {
    it("Should correctly verify review hash", async function () {
      const { registry } = await loadFixture(deployRegistryFixture);
      const h = generateHashes();
      await registry.submitReview(h.reviewId, h.repoHash, h.prHash, h.reviewHash, 50);

      expect(await registry.verifyReview(h.reviewId, h.reviewHash)).to.equal(true);
      expect(await registry.verifyReview(h.reviewId, h.repoHash)).to.equal(false);
      expect(await registry.verifyReview(hre.ethers.keccak256(hre.ethers.toUtf8Bytes("nonexistent")), h.reviewHash)).to.equal(false);
    });
  });
});
