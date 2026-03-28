import { formatUnits, parseUnits } from "viem";

export const USDC_DECIMALS = 6;

export function formatUSDC(amount: bigint): string {
  return formatUnits(amount, USDC_DECIMALS);
}

export function parseUSDC(amount: string): bigint {
  return parseUnits(amount, USDC_DECIMALS);
}

export function formatPeriod(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  if (days >= 365) return `${Math.floor(days / 365)} year(s)`;
  if (days >= 30) return `${Math.floor(days / 30)} month(s)`;
  if (days >= 7) return `${Math.floor(days / 7)} week(s)`;
  if (days >= 1) return `${days} day(s)`;
  const hours = Math.floor(seconds / 3600);
  if (hours >= 1) return `${hours} hour(s)`;
  return `${Math.floor(seconds / 60)} minute(s)`;
}

export function shortenAddress(address: string): string {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function calculateFee(amount: bigint, feeBps: bigint): bigint {
  return (amount * feeBps) / 10000n;
}

// Common period presets in seconds
export const PERIOD_PRESETS = {
  "1 Day": 86400,
  "1 Week": 604800,
  "30 Days": 2592000,
  "365 Days": 31536000,
} as const;
