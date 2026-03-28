import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat, baseSepolia, base } from "viem/chains";

function getEnvOrThrow(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} env var is required`);
  return value;
}

export const BATCH_SIZE = parseInt(process.env.BATCH_SIZE || "50", 10);

function getChain() {
  const chainId = parseInt(process.env.CHAIN_ID || "31337", 10);
  return chainId === 8453 ? base : chainId === 84532 ? baseSepolia : hardhat;
}

function createConfig() {
  const chain = getChain();
  const rpcUrl = getEnvOrThrow("RPC_URL");
  const account = privateKeyToAccount(getEnvOrThrow("PRIVATE_KEY") as `0x${string}`);
  const hubAddress = getEnvOrThrow("HUB_ADDRESS") as `0x${string}`;

  const publicClient = createPublicClient({
    chain,
    transport: http(rpcUrl),
  });

  const walletClient = createWalletClient({
    account,
    chain,
    transport: http(rpcUrl),
  });

  return { publicClient, walletClient, account, hubAddress, chain } as const;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _config: ReturnType<typeof createConfig> | undefined;

export function getConfig() {
  if (!_config) {
    _config = createConfig();
  }
  return _config;
}
