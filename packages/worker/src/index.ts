import { INTERVAL_MS } from "./config";
import { runChargePass } from "./charger";

let chargeInProgress = false;

async function main() {
  console.log(`Subscription worker started. Interval: ${INTERVAL_MS}ms`);

  // Run immediately on start
  await runChargePass();

  // Then run on interval with concurrency guard
  setInterval(async () => {
    if (chargeInProgress) {
      console.log("Charge pass still running, skipping this interval.");
      return;
    }
    chargeInProgress = true;
    try {
      await runChargePass();
    } catch (error) {
      console.error("Charge pass error:", error);
    } finally {
      chargeInProgress = false;
    }
  }, INTERVAL_MS);
}

main().catch((error) => {
  console.error("Worker failed to start:", error);
  process.exit(1);
});
