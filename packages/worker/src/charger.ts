import { SUBSCRIPTIONS_HUB_ABI } from "@subscription/contracts";
import { publicClient, walletClient, HUB_ADDRESS, BATCH_SIZE } from "./config";

export async function runChargePass() {
  const totalSubs = await publicClient.readContract({
    address: HUB_ADDRESS,
    abi: SUBSCRIPTIONS_HUB_ABI,
    functionName: "subscriptionCount",
  });

  if (totalSubs === 0n) {
    console.log("No subscriptions found.");
    return;
  }

  const block = await publicClient.getBlock();
  const now = block.timestamp;
  const dueSubIds: bigint[] = [];

  // Scan all subscriptions for due ones
  for (let i = 0n; i < totalSubs; i++) {
    const sub = await publicClient.readContract({
      address: HUB_ADDRESS,
      abi: SUBSCRIPTIONS_HUB_ABI,
      functionName: "getSubscription",
      args: [i],
    });

    if (sub.active && BigInt(sub.nextChargeTime) <= now) {
      dueSubIds.push(i);
    }
  }

  if (dueSubIds.length === 0) {
    console.log("No due subscriptions.");
    return;
  }

  console.log(`Found ${dueSubIds.length} due subscription(s). Charging in batches of ${BATCH_SIZE}...`);

  // Charge in batches
  for (let i = 0; i < dueSubIds.length; i += BATCH_SIZE) {
    const batch = dueSubIds.slice(i, i + BATCH_SIZE);
    console.log(`Charging batch ${Math.floor(i / BATCH_SIZE) + 1}: [${batch.join(", ")}]`);

    try {
      const hash = await walletClient.writeContract({
        address: HUB_ADDRESS,
        abi: SUBSCRIPTIONS_HUB_ABI,
        functionName: "chargeMany",
        args: [batch],
      });

      const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 60_000 });
      if (receipt.status === "reverted") {
        throw new Error(`Transaction reverted: ${receipt.transactionHash}`);
      }
      console.log(`Batch charged. Tx: ${receipt.transactionHash}`);
    } catch (error) {
      console.error("Batch charge failed:", error);
    }
  }
}
