#!/bin/bash

# Start local Hardhat node, deploy contract, and launch frontend
# Usage: ./dev.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

cleanup() {
  echo ""
  echo "Shutting down..."
  kill $HARDHAT_PID $FRONTEND_PID 2>/dev/null
  wait $HARDHAT_PID $FRONTEND_PID 2>/dev/null
  echo "Done."
}
trap cleanup EXIT INT TERM

# Start Hardhat node in background
echo "Starting Hardhat node..."
cd "$SCRIPT_DIR/packages/contracts"
npx hardhat node &
HARDHAT_PID=$!

# Wait for Hardhat to be ready
echo "Waiting for Hardhat node..."
until curl -s -o /dev/null http://127.0.0.1:8545; do
  sleep 0.5
done
echo "Hardhat node is ready."

# Deploy contract
echo "Deploying contracts..."
npm run deploy:local

# Start frontend with hardhat enabled
echo "Starting frontend..."
cd "$SCRIPT_DIR/packages/frontend"
NEXT_PUBLIC_ENABLE_HARDHAT=true npm run dev &
FRONTEND_PID=$!

echo ""
echo "========================================="
echo "  Hardhat node:  http://127.0.0.1:8545"
echo "  Frontend:      http://localhost:3000"
echo "  Press Ctrl+C to stop all services"
echo "========================================="
echo ""

# Wait for either process to exit
wait
