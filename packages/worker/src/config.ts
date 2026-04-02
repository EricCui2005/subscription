import * as dotenv from "dotenv";
dotenv.config();

import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat, baseSepolia, base } from "viem/chains";

function getEnvOrThrow(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

const RPC_URL = process.env.RPC_URL || "http://127.0.0.1:8545";
const PRIVATE_KEY = getEnvOrThrow("PRIVATE_KEY");
export const HUB_ADDRESS = getEnvOrThrow("HUB_ADDRESS") as `0x${string}`;
export const BATCH_SIZE = parseInt(process.env.BATCH_SIZE || "50", 10);
export const INTERVAL_MS = parseInt(process.env.INTERVAL_MS || "60000", 10);

const chainId = parseInt(process.env.CHAIN_ID || "31337", 10);
const chain = chainId === 8453 ? base : chainId === 84532 ? baseSepolia : hardhat;

export const publicClient = createPublicClient({
  chain,
  transport: http(RPC_URL),
});

const account = privateKeyToAccount(PRIVATE_KEY as `0x${string}`);

export const walletClient = createWalletClient({
  account,
  chain,
  transport: http(RPC_URL),
});
