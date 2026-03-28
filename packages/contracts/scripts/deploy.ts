import hre from "hardhat";
import * as dotenv from "dotenv";

dotenv.config();

async function main() {
  const feeBps = BigInt(process.env.FEE_BPS || "200");
  const feeCollector = process.env.FEE_COLLECTOR;

  if (!feeCollector) {
    const [deployer] = await hre.viem.getWalletClients();
    console.log("Deploying SubscriptionsHub contract...");
    console.log("Deployer:", deployer.account.address);
    console.log("Fee (bps):", feeBps.toString());
    console.log("Fee Collector:", deployer.account.address);

    const hub = await hre.viem.deployContract("SubscriptionsHub", [
      feeBps,
      deployer.account.address,
    ]);

    console.log("\nSubscriptionsHub deployed to:", hub.address);

    // Deploy MockUSDC on local/testnet
    if (hre.network.name === "localhost" || hre.network.name === "baseSepolia") {
      const usdc = await hre.viem.deployContract("MockUSDC");
      console.log("MockUSDC deployed to:", usdc.address);
    }

    console.log("\nTo verify on BaseScan:");
    console.log(
      `npx hardhat verify --network ${hre.network.name} ${hub.address} ${feeBps} ${deployer.account.address}`
    );

    return;
  }

  console.log("Deploying SubscriptionsHub contract...");
  console.log("Fee (bps):", feeBps.toString());
  console.log("Fee Collector:", feeCollector);

  const hub = await hre.viem.deployContract("SubscriptionsHub", [
    feeBps,
    feeCollector as `0x${string}`,
  ]);

  console.log("\nSubscriptionsHub deployed to:", hub.address);
  console.log("\nTo verify on BaseScan:");
  console.log(
    `npx hardhat verify --network ${hre.network.name} ${hub.address} ${feeBps} ${feeCollector}`
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
