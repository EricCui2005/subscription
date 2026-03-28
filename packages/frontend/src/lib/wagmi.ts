import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { base, baseSepolia, hardhat } from "wagmi/chains";
import { http } from "wagmi";

const projectId = process.env.NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID;

if (!projectId && typeof window !== "undefined") {
  console.warn(
    "Missing NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID. Get one at https://cloud.walletconnect.com/"
  );
}

const chains = [
  base,
  baseSepolia,
  ...(process.env.NEXT_PUBLIC_ENABLE_HARDHAT === "true" ? [hardhat] : []),
] as const;

const transports: Record<number, ReturnType<typeof http>> = {};
for (const chain of chains) {
  transports[chain.id] = http();
}

export const config = getDefaultConfig({
  appName: "Subscriptions",
  projectId: projectId || "placeholder",
  chains,
  ssr: true,
  transports,
});
