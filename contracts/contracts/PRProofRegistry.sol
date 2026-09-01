// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract PRProofRegistry {
    struct Review {
        address reviewer;
        bytes32 repoHash;
        bytes32 prHash;
        bytes32 reviewHash;
        uint8 riskScore;    // 0-100
        uint64 timestamp;
        bool exists;
    }

    mapping(bytes32 => Review) public reviews;
    mapping(address => bytes32[]) public reviewerHistory;
    uint256 public reviewCount;

    event ReviewSubmitted(
        bytes32 indexed reviewId,
        address indexed reviewer,
        bytes32 repoHash,
        bytes32 prHash,
        bytes32 reviewHash,
        uint8 riskScore,
        uint64 timestamp
    );

    function submitReview(
        bytes32 reviewId,
        bytes32 repoHash,
        bytes32 prHash,
        bytes32 reviewHash,
        uint8 riskScore
    ) external {
        require(riskScore <= 100, "Risk score must be 0-100");
        require(!reviews[reviewId].exists, "Review already exists");
        require(reviewId != bytes32(0), "Invalid reviewId");
        require(repoHash != bytes32(0), "Invalid repoHash");
        require(prHash != bytes32(0), "Invalid prHash");
        require(reviewHash != bytes32(0), "Invalid reviewHash");

        uint64 currentTimestamp = uint64(block.timestamp);

        reviews[reviewId] = Review({
            reviewer: msg.sender,
            repoHash: repoHash,
            prHash: prHash,
            reviewHash: reviewHash,
            riskScore: riskScore,
            timestamp: currentTimestamp,
            exists: true
        });

        reviewerHistory[msg.sender].push(reviewId);
        reviewCount++;

        emit ReviewSubmitted(
            reviewId,
            msg.sender,
            repoHash,
            prHash,
            reviewHash,
            riskScore,
            currentTimestamp
        );
    }

    function getReview(bytes32 reviewId) external view returns (Review memory) {
        require(reviews[reviewId].exists, "Review does not exist");
        return reviews[reviewId];
    }

    function getReviewsByReviewer(address reviewer) external view returns (bytes32[] memory) {
        return reviewerHistory[reviewer];
    }

    function getReviewerStats(address reviewer) external view returns (uint256 total, uint256 lowRisk, uint256 mediumRisk, uint256 highRisk) {
        bytes32[] storage userReviews = reviewerHistory[reviewer];
        total = userReviews.length;
        
        for (uint256 i = 0; i < total; i++) {
            uint8 score = reviews[userReviews[i]].riskScore;
            if (score <= 33) {
                lowRisk++;
            } else if (score <= 66) {
                mediumRisk++;
            } else {
                highRisk++;
            }
        }
    }

    function verifyReview(bytes32 reviewId, bytes32 reviewHash) external view returns (bool) {
        if (!reviews[reviewId].exists) {
            return false;
        }
        return reviews[reviewId].reviewHash == reviewHash;
    }
}
