// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title PRProofRegistry
/// @notice A public, timestamped commitment log for AI code-review evidence.
///
/// @dev What this contract does and does not prove.
///
/// It proves that a particular address submitted a particular 32-byte evidence
/// commitment at a particular block time, and that the commitment has not
/// changed since. That is all a chain can honestly provide here.
///
/// It does NOT prove that the review is correct, that the AI reasoned well, or
/// that the submitter is trustworthy. Anyone may attest to anything; the value
/// is in the binding between an identity, an evidence hash and a timestamp.
///
/// Only commitments are stored. No source code, no review text, no personal
/// data ever reaches this contract, so anchoring a review of a private
/// repository does not disclose its contents.
contract PRProofRegistry {
    /// @notice Consensus outcome between the two independent reviewers.
    /// SINGLE means only one reviewer ran, so no consensus was computed.
    enum Consensus {
        SINGLE,
        STRONG,
        PARTIAL,
        DISAGREEMENT
    }

    struct Attestation {
        address reviewer;         // who submitted this attestation
        bytes32 repositoryHash;   // commitment to "owner/repo"
        bytes32 pullRequestHash;  // commitment to repository + PR number
        bytes32 sourceCommitHash; // commitment to the base and head commits
        bytes32 evidenceHash;     // SHA-256 of the canonical evidence bundle
        uint8 riskScore;          // 0-100, highest across reviewers
        uint8 reviewerCount;      // how many AI reviewers contributed
        Consensus consensus;      // agreement outcome
        uint16 agreementBps;      // agreement score in basis points (0-10000)
        uint16 evidenceVersion;   // evidence schema major*100 + minor
        uint64 timestamp;         // block timestamp at submission
        bool exists;
    }

    mapping(bytes32 => Attestation) private _attestations;
    mapping(address => bytes32[]) private _byReviewer;
    /// @dev Lets a verifier find attestations from the evidence hash alone,
    ///      without needing to know the attestation id.
    mapping(bytes32 => bytes32[]) private _byEvidence;

    uint256 public attestationCount;

    event ReviewAttested(
        bytes32 indexed attestationId,
        address indexed reviewer,
        bytes32 indexed evidenceHash,
        bytes32 repositoryHash,
        bytes32 pullRequestHash,
        bytes32 sourceCommitHash,
        uint8 riskScore,
        Consensus consensus,
        uint16 agreementBps,
        uint64 timestamp
    );

    error AttestationExists(bytes32 attestationId);
    error ZeroHash(string field);
    error RiskScoreOutOfRange(uint8 riskScore);
    error AgreementOutOfRange(uint16 agreementBps);
    error NoReviewers();
    error UnknownAttestation(bytes32 attestationId);

    /// @notice Anchor an evidence commitment.
    /// @param attestationId Caller-supplied identifier, unique per attestation.
    /// @param repositoryHash Commitment to the repository identifier.
    /// @param pullRequestHash Commitment to the repository and PR number.
    /// @param sourceCommitHash Commitment to the base and head commit SHAs.
    /// @param evidenceHash SHA-256 of the canonical evidence bundle.
    /// @param riskScore Highest risk score across reviewers, 0-100.
    /// @param reviewerCount Number of AI reviewers that contributed.
    /// @param consensus Consensus outcome between reviewers.
    /// @param agreementBps Agreement score in basis points, 0-10000.
    /// @param evidenceVersion Evidence schema version, major*100 + minor.
    function submitAttestation(
        bytes32 attestationId,
        bytes32 repositoryHash,
        bytes32 pullRequestHash,
        bytes32 sourceCommitHash,
        bytes32 evidenceHash,
        uint8 riskScore,
        uint8 reviewerCount,
        Consensus consensus,
        uint16 agreementBps,
        uint16 evidenceVersion
    ) external {
        if (attestationId == bytes32(0)) revert ZeroHash("attestationId");
        if (repositoryHash == bytes32(0)) revert ZeroHash("repositoryHash");
        if (pullRequestHash == bytes32(0)) revert ZeroHash("pullRequestHash");
        if (sourceCommitHash == bytes32(0)) revert ZeroHash("sourceCommitHash");
        if (evidenceHash == bytes32(0)) revert ZeroHash("evidenceHash");
        if (_attestations[attestationId].exists) revert AttestationExists(attestationId);
        if (riskScore > 100) revert RiskScoreOutOfRange(riskScore);
        if (agreementBps > 10000) revert AgreementOutOfRange(agreementBps);
        if (reviewerCount == 0) revert NoReviewers();

        uint64 ts = uint64(block.timestamp);

        _attestations[attestationId] = Attestation({
            reviewer: msg.sender,
            repositoryHash: repositoryHash,
            pullRequestHash: pullRequestHash,
            sourceCommitHash: sourceCommitHash,
            evidenceHash: evidenceHash,
            riskScore: riskScore,
            reviewerCount: reviewerCount,
            consensus: consensus,
            agreementBps: agreementBps,
            evidenceVersion: evidenceVersion,
            timestamp: ts,
            exists: true
        });

        _byReviewer[msg.sender].push(attestationId);
        _byEvidence[evidenceHash].push(attestationId);
        unchecked {
            attestationCount++;
        }

        emit ReviewAttested(
            attestationId,
            msg.sender,
            evidenceHash,
            repositoryHash,
            pullRequestHash,
            sourceCommitHash,
            riskScore,
            consensus,
            agreementBps,
            ts
        );
    }

    /// @notice Read an attestation. Reverts if it does not exist.
    function getAttestation(bytes32 attestationId) external view returns (Attestation memory) {
        Attestation memory a = _attestations[attestationId];
        if (!a.exists) revert UnknownAttestation(attestationId);
        return a;
    }

    /// @notice Whether an attestation id has been used.
    function exists(bytes32 attestationId) external view returns (bool) {
        return _attestations[attestationId].exists;
    }

    /// @notice The verification primitive: does this id commit to this evidence?
    /// @dev Returns false rather than reverting for unknown ids so a caller can
    ///      distinguish "not anchored" from "anchored with a different hash"
    ///      by pairing this with `exists`.
    function verifyEvidence(bytes32 attestationId, bytes32 evidenceHash)
        external
        view
        returns (bool)
    {
        Attestation storage a = _attestations[attestationId];
        return a.exists && a.evidenceHash == evidenceHash;
    }

    /// @notice Every attestation submitted for a given evidence hash.
    function getAttestationsByEvidence(bytes32 evidenceHash)
        external
        view
        returns (bytes32[] memory)
    {
        return _byEvidence[evidenceHash];
    }

    function getReviewerAttestationCount(address reviewer) external view returns (uint256) {
        return _byReviewer[reviewer].length;
    }

    /// @notice Paginated reviewer history.
    /// @dev Paginated because an unbounded return grows without limit; callers
    ///      should page rather than rely on the whole array fitting in a call.
    function getReviewerAttestations(address reviewer, uint256 offset, uint256 limit)
        external
        view
        returns (bytes32[] memory page)
    {
        bytes32[] storage all = _byReviewer[reviewer];
        if (offset >= all.length) return new bytes32[](0);
        uint256 end = offset + limit;
        if (end > all.length) end = all.length;
        page = new bytes32[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            page[i - offset] = all[i];
        }
    }

    /// @notice Aggregate counts for a reviewer.
    /// @dev O(n) over the reviewer's history. Intended for off-chain `eth_call`
    ///      only; do not call this from another contract.
    function getReviewerStats(address reviewer)
        external
        view
        returns (
            uint256 total,
            uint256 lowRisk,
            uint256 mediumRisk,
            uint256 highRisk,
            uint256 criticalRisk,
            uint256 disagreements
        )
    {
        bytes32[] storage all = _byReviewer[reviewer];
        total = all.length;
        for (uint256 i = 0; i < total; i++) {
            Attestation storage a = _attestations[all[i]];
            uint8 score = a.riskScore;
            // Bands match the risk_score ranges the reviewer prompts enforce.
            if (score <= 25) lowRisk++;
            else if (score <= 55) mediumRisk++;
            else if (score <= 80) highRisk++;
            else criticalRisk++;

            if (a.consensus == Consensus.DISAGREEMENT) disagreements++;
        }
    }
}
