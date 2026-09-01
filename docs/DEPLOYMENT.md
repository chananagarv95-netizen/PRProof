# PRProof Deployment Guide

## Smart Contract Deployment (Sepolia)

### Prerequisites
- Sepolia ETH in deployer wallet (get from faucet: https://sepoliafaucet.com)
- Alchemy/Infura Sepolia RPC URL

### Steps

```bash
cd contracts

# Create .env
cp .env.example .env
# Edit .env with your SEPOLIA_RPC_URL and DEPLOYER_PRIVATE_KEY

# Deploy
npx hardhat run scripts/deploy.js --network sepolia
```

Save the deployed contract address. You'll need it for the frontend.

> ⚠️ NEVER commit your private key. Use environment variables only.

---

## Backend Deployment

### Render / Railway / Fly.io

1. Create a new web service
2. Set the root directory to `backend`
3. Set build command: `pip install -r requirements.txt`
4. Set start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
5. Set environment variables:
   - `AI_PROVIDER=anthropic`
   - `ANTHROPIC_API_KEY=sk-ant-...`
   - `CORS_ORIGINS=["https://your-frontend-domain.vercel.app"]`
   - `DEBUG=false`

### Docker (Alternative)

```dockerfile
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

---

## Frontend Deployment

### Vercel (Recommended)

1. Connect your GitHub repository to Vercel
2. Set the root directory to `frontend`
3. Set environment variables:
   - `NEXT_PUBLIC_BACKEND_URL=https://your-backend.onrender.com`
   - `NEXT_PUBLIC_CONTRACT_ADDRESS=0x...` (from contract deployment)
   - `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=...` (from WalletConnect Cloud)
   - `NEXT_PUBLIC_SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/...`
4. Deploy

### Environment Variables Summary

| Variable | Where | Required |
|----------|-------|----------|
| `AI_PROVIDER` | Backend | Yes |
| `ANTHROPIC_API_KEY` | Backend | Yes (if using Anthropic) |
| `GOOGLE_AI_API_KEY` | Backend | Yes (if using Gemini) |
| `GITHUB_TOKEN` | Backend | No (for private repos) |
| `CORS_ORIGINS` | Backend | Yes (for production) |
| `DATABASE_URL` | Backend | No (defaults to SQLite) |
| `NEXT_PUBLIC_BACKEND_URL` | Frontend | Yes |
| `NEXT_PUBLIC_CONTRACT_ADDRESS` | Frontend | Yes |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | Frontend | Recommended |
| `NEXT_PUBLIC_SEPOLIA_RPC_URL` | Frontend | Recommended |
| `SEPOLIA_RPC_URL` | Contracts | For deployment |
| `DEPLOYER_PRIVATE_KEY` | Contracts | For deployment |
