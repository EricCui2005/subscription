import * as dotenv from "dotenv";
dotenv.config();

import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat, baseSepolia, base } from "viem/chains";

export const RPC_URL = process.env.RPC_URL || "http://127.0.0.1:8545";
export const PRIVATE_KEY = process.env.PRIVATE_KEY || "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"; // Hardhat account #0
export const HUB_ADDRESS = (process.env.HUB_ADDRESS || "0x5fbdb2315678afecb367f032d93f642f64180aa3") as `0x${string}`;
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
