# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in PRProof, please report it responsibly.

**Do NOT open a public GitHub issue for security vulnerabilities.**

Instead, please email the maintainers directly or use GitHub's private vulnerability reporting feature.

## Security Design Principles

PRProof is designed with the following security principles:

### What the blockchain stores
- Cryptographic hashes (SHA-256) of review artifacts
- Reviewer wallet address
- Hashed repository and PR identifiers
- Risk score (0-100)
- Timestamp

### What the blockchain does NOT store
- Source code
- Repository contents
- API keys or secrets
- Full review reports
- Personal information

### API Key Handling
- All API keys are stored as environment variables
- No secrets are committed to the repository
- Frontend never has access to backend API keys
- GitHub tokens are optional and server-side only

### Input Validation
- All GitHub URLs are validated before processing
- AI outputs are validated against strict Pydantic schemas
- Request sizes are limited
- CORS is configured to restrict origins

### Verification
- Review verification computes hashes independently
- No verification result is based solely on database flags
- Users can independently reproduce the hash computation

## Supported Versions

| Version | Supported |
|---------|-----------|
| 0.1.x   | ✅        |

## Smart Contract

The PRProofRegistry contract is deployed on Ethereum Sepolia (testnet).
It has not been audited by a third-party security firm.
Do not use it for production purposes without a proper audit.
