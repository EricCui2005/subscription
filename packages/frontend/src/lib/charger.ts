import { SUBSCRIPTIONS_HUB_ABI } from "@subscription/contracts";
import { getConfig, BATCH_SIZE } from "./worker-config";

export interface BatchResult {
  ids: string[];
  txHash: string;
  status: "success" | "failed";
  error?: string;
}

export interface ChargePassResult {
  totalSubs: number;
  dueCount: number;
  batches: BatchResult[];
}

export async function runChargePass(): Promise<ChargePassResult> {
  const { publicClient, walletClient, account, hubAddress, chain } = getConfig();

  const totalSubs = await publicClient.readContract({
    address: hubAddress,
    abi: SUBSCRIPTIONS_HUB_ABI,
    functionName: "subscriptionCount",
  });

  if (totalSubs === 0n) {
    return { totalSubs: 0, dueCount: 0, batches: [] };
  }

  const block = await publicClient.getBlock();
  const now = block.timestamp;
  const dueSubIds: bigint[] = [];

  for (let i = 0n; i < totalSubs; i++) {
    const sub = await publicClient.readContract({
      address: hubAddress,
      abi: SUBSCRIPTIONS_HUB_ABI,
      functionName: "getSubscription",
      args: [i],
    });

    if (sub.active && BigInt(sub.nextChargeTime) <= now) {
      dueSubIds.push(i);
    }
  }

  const batches: BatchResult[] = [];

  for (let i = 0; i < dueSubIds.length; i += BATCH_SIZE) {
    const batch = dueSubIds.slice(i, i + BATCH_SIZE);

    try {
      const hash = await walletClient.writeContract({
        account,
        chain,
        address: hubAddress,
        abi: SUBSCRIPTIONS_HUB_ABI,
        functionName: "chargeMany",
        args: [batch],
      });

      const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 60_000 });
      if (receipt.status === "reverted") {
        throw new Error(`Transaction reverted: ${receipt.transactionHash}`);
      }
      batches.push({
        ids: batch.map(String),
        txHash: receipt.transactionHash,
        status: "success",
      });
    } catch (error) {
      batches.push({
        ids: batch.map(String),
        txHash: "",
        status: "failed",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    totalSubs: Number(totalSubs),
    dueCount: dueSubIds.length,
    batches,
  };
}
