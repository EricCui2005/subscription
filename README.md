# Subscriptions — On-chain Recurring Payments

Pull-based recurring subscription service using USDC on Base. Creators make plans, subscribers approve USDC once, and a worker periodically charges due subscriptions via `transferFrom`. Protocol takes a configurable fee (default 2%) on each charge.

## Architecture

- **SubscriptionsHub.sol** — Single contract managing plans, subscriptions, and charges (with Pausable emergency stop)
- **Frontend** — Next.js + wagmi + RainbowKit for creators and subscribers
- **Worker** — Node.js service that scans and batch-charges due subscriptions

## Fee Model

- Fee is in basis points (bps): 200 = 2%
- Max fee cap: 1000 bps (10%)
- Each charge: subscriber pays `price`, provider receives `price - fee`, feeCollector receives `fee`
- Fee is split at charge time via two `transferFrom` calls

## Quick Start

```bash
# Install dependencies
npm install

# Run full local stack (Hardhat + deploy + frontend)
./dev.sh
```

## Commands

```bash
# Contracts
npm run contracts:compile     # Compile Solidity
npm run contracts:test        # Run tests
npm run contracts:deploy:local # Deploy to local Hardhat node

# Frontend
npm run frontend:dev          # Start Next.js dev server
npm run frontend:build        # Production build

# Worker
npm run worker:dev            # Start charge worker
```

## Project Structure

```
packages/
  contracts/    # Solidity contracts, tests, deploy scripts, ABI exports
  frontend/     # Next.js app with wagmi hooks
  worker/       # Cron service for batch charging
```

## Environment Variables

### Frontend
- `NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID` — WalletConnect project ID
- `NEXT_PUBLIC_ENABLE_HARDHAT` — Set to "true" for local dev

### Worker
- `RPC_URL` — JSON-RPC endpoint
- `PRIVATE_KEY` — Worker wallet private key
- `HUB_ADDRESS` — SubscriptionsHub contract address
- `CHAIN_ID` — Target chain (31337, 84532, 8453)
- `BATCH_SIZE` — Max subscriptions per batch (default: 50)
- `INTERVAL_MS` — Charge interval in ms (default: 60000)

### Deploy
- `FEE_BPS` — Initial fee (default: 200 = 2%)
- `FEE_COLLECTOR` — Fee collector address (defaults to deployer)
- `PRIVATE_KEY` — Deployer private key
- `BASE_RPC_URL` / `BASE_SEPOLIA_RPC_URL` — RPC endpoints
