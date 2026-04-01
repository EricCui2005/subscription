import { createPublicClient, createWalletClient, http, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat } from "viem/chains";
import { SUBSCRIPTIONS_HUB_ABI } from "../exports";

const HUB = "0x5fbdb2315678afecb367f032d93f642f64180aa3" as const;
const USDC = "0xe7f1725e7734ce288f8367e1bb143e90bb3f0512" as const;
const transport = http("http://127.0.0.1:8545");

const creator = privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80");
const subscriber = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");

const pub = createPublicClient({ chain: hardhat, transport });
const creatorWallet = createWalletClient({ account: creator, chain: hardhat, transport });
const subWallet = createWalletClient({ account: subscriber, chain: hardhat, transport });

const erc20Abi = parseAbi([
  "function approve(address spender, uint256 amount) returns (bool)",
  "function balanceOf(address) view returns (uint256)",
]);

async function main() {
  // Step 1: Create a plan (10 USDC, 30-day period)
  console.log("Creating plan...");
  let hash = await creatorWallet.writeContract({
    address: HUB, abi: SUBSCRIPTIONS_HUB_ABI, functionName: "createPlan",
    args: [USDC, 10_000_000n, 2_592_000, "test-plan"],
    account: creator, chain: hardhat,
  });
  await pub.waitForTransactionReceipt({ hash });
  console.log("Plan created (planId=0)");

  // Step 2: Check subscriber USDC balance
  const bal = await pub.readContract({ address: USDC, abi: erc20Abi, functionName: "balanceOf", args: [subscriber.address] });
  console.log("Subscriber USDC balance:", Number(bal) / 1e6);

  // Step 3: Approve Hub to spend USDC
  console.log("Approving USDC...");
  hash = await subWallet.writeContract({
    address: USDC, abi: erc20Abi, functionName: "approve",
    args: [HUB, 10_000_000_000n],
    account: subscriber, chain: hardhat,
  });
  await pub.waitForTransactionReceipt({ hash });
  console.log("USDC approved");

  // Step 4: Subscribe
  console.log("Subscribing to plan 0...");
  hash = await subWallet.writeContract({
    address: HUB, abi: SUBSCRIPTIONS_HUB_ABI, functionName: "subscribe",
    args: [0n],
    account: subscriber, chain: hardhat,
  });
  await pub.waitForTransactionReceipt({ hash });
  console.log("Subscribed!");

  // Step 5: Verify
  const count = await pub.readContract({ address: HUB, abi: SUBSCRIPTIONS_HUB_ABI, functionName: "subscriptionCount" });
  console.log("Total subscriptions:", Number(count));
  const sub = await pub.readContract({ address: HUB, abi: SUBSCRIPTIONS_HUB_ABI, functionName: "getSubscription", args: [0n] });
  console.log("Subscription #0:", { subscriber: sub.subscriber, active: sub.active, nextChargeTime: Number(sub.nextChargeTime) });
}

main().catch(console.error);
