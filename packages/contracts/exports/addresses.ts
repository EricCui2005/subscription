// Contract addresses per network
// Update these after deployment
export const HUB_ADDRESSES = {
  // Base Mainnet
  8453: "0x0000000000000000000000000000000000000000" as const,
  // Base Sepolia
  84532: "0x0000000000000000000000000000000000000000" as const,
  // Local Hardhat
  31337: "0x5fbdb2315678afecb367f032d93f642f64180aa3" as const,
} as const;

// USDC addresses per network
export const USDC_ADDRESSES = {
  // Base Mainnet (native USDC)
  8453: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const,
  // Base Sepolia (MockUSDC — update after deploy)
  84532: "0x0000000000000000000000000000000000000000" as const,
  // Local Hardhat (MockUSDC — update after deploy)
  31337: "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512" as const,
} as const;

export type SupportedChainId = keyof typeof HUB_ADDRESSES;

export function isSupported(chainId: number): chainId is SupportedChainId {
  return chainId in HUB_ADDRESSES;
}
