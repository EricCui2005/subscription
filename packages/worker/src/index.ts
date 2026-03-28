import { INTERVAL_MS } from "./config";
import { runChargePass } from "./charger";

async function main() {
  console.log(`Subscription worker started. Interval: ${INTERVAL_MS}ms`);

  // Run immediately on start
  await runChargePass();

  // Then run on interval
  setInterval(async () => {
    try {
      await runChargePass();
    } catch (error) {
      console.error("Charge pass error:", error);
    }
  }, INTERVAL_MS);
}

main().catch((error) => {
  console.error("Worker failed to start:", error);
  process.exit(1);
});
