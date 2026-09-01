# Contributing to PRProof

Thank you for your interest in contributing to PRProof!

## Development Setup

### Prerequisites

- Node.js >= 18
- Python >= 3.11
- MetaMask or another EVM-compatible wallet
- Sepolia ETH (for testing blockchain features)

### Getting Started

1. Fork and clone the repository
2. Set up each component:

```bash
# Backend
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Fill in your API keys

# Frontend
cd ../frontend
npm install
cp .env.example .env.local
# Fill in configuration

# Contracts
cd ../contracts
npm install
```

3. Run tests:

```bash
# Backend tests
cd backend && python -m pytest tests/ -v

# Contract tests
cd contracts && npx hardhat test

# Frontend build check
cd frontend && npm run build
```

## Pull Request Process

1. Create a feature branch from `main`
2. Make your changes with clear, descriptive commits
3. Add tests for new functionality
4. Ensure all existing tests pass
5. Update documentation if needed
6. Submit a PR with a clear description

## Code Style

- **Python**: Follow PEP 8, use type hints, use Pydantic for data models
- **TypeScript**: Use strict TypeScript, prefer interfaces over types for objects
- **Solidity**: Follow Solidity style guide, comprehensive NatSpec comments

## Architecture Principles

- Keep frontend, backend, and blockchain responsibilities clearly separated
- Never expose secrets to the frontend
- Validate all external inputs
- Handle all error cases explicitly
- No fake/mock data in production code paths

## Reporting Issues

Please use GitHub Issues with the appropriate template.

## Security

For security vulnerabilities, please see [SECURITY.md](SECURITY.md).
