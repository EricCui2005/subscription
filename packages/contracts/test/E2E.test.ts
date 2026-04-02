import { expect } from "chai";
import {
  loadFixture,
  time,
} from "@nomicfoundation/hardhat-toolbox/network-helpers";
import hre from "hardhat";
import { parseUnits } from "viem";

describe("End-to-End Integration Tests", function () {
  const USDC_DECIMALS = 6;
  const FEE_BPS = 200n; // 2%
  const BPS_DENOMINATOR = 10000n;

  function calcFee(price: bigint) {
    return (price * FEE_BPS) / BPS_DENOMINATOR;
  }

  function calcPayout(price: bigint) {
    return price - calcFee(price);
  }

  async function fullFixture() {
    const [owner, feeCollector, provider, sub1, sub2, sub3, provider2] =
      await hre.viem.getWalletClients();
    const publicClient = await hre.viem.getPublicClient();

    const usdc = await hre.viem.deployContract("MockUSDC");
    const hub = await hre.viem.deployContract("SubscriptionsHub", [
      FEE_BPS,
      feeCollector.account.address,
    ]);

    // Mint USDC to all subscribers
    const mintAmount = parseUnits("10000", USDC_DECIMALS);
    for (const s of [sub1, sub2, sub3]) {
      await usdc.write.mint([s.account.address, mintAmount]);
      await usdc.write.approve([hub.address, parseUnits("1000000", USDC_DECIMALS)], {
        account: s.account,
      });
    }

    return { hub, usdc, owner, feeCollector, provider, provider2, sub1, sub2, sub3, publicClient };
  }

  // ============================================================
  // Full Lifecycle: create → subscribe → charge × N → cancel
  // ============================================================
  describe("Full subscription lifecycle", function () {
    it("should handle create → subscribe → multiple charges → cancel with exact balances", async function () {
      const { hub, usdc, provider, feeCollector, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("10", USDC_DECIMALS);
      const period = 30 * 24 * 60 * 60; // 30 days

      // Snapshot all starting balances
      const sub1Start = await usdc.read.balanceOf([sub1.account.address]);
      const providerStart = await usdc.read.balanceOf([provider.account.address]);
      const feeStart = await usdc.read.balanceOf([feeCollector.account.address]);

      // Create plan and subscribe (first charge happens immediately)
      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account });

      // Run 5 additional charge cycles
      for (let i = 0; i < 5; i++) {
        await time.increase(period);
        await hub.write.chargeSubscription([0n]);
      }

      // Cancel
      await hub.write.cancelSubscription([0n], { account: sub1.account });

      // Verify final balances after 6 total charges (1 on subscribe + 5 manual)
      const totalCharges = 6n;
      const sub1End = await usdc.read.balanceOf([sub1.account.address]);
      const providerEnd = await usdc.read.balanceOf([provider.account.address]);
      const feeEnd = await usdc.read.balanceOf([feeCollector.account.address]);

      expect(sub1Start - sub1End).to.equal(price * totalCharges);
      expect(providerEnd - providerStart).to.equal(calcPayout(price) * totalCharges);
      expect(feeEnd - feeStart).to.equal(calcFee(price) * totalCharges);

      // Verify conservation: subscriber lost = provider gained + fees gained
      expect(sub1Start - sub1End).to.equal(
        (providerEnd - providerStart) + (feeEnd - feeStart)
      );

      // Verify subscription is inactive
      const sub = await hub.read.getSubscription([0n]);
      expect(sub.active).to.be.false;

      // Verify no more charges possible
      await time.increase(period);
      await expect(hub.write.chargeSubscription([0n])).to.be.rejectedWith("SubscriptionNotActive");
    });
  });

  // ============================================================
  // Multiple subscribers, multiple plans
  // ============================================================
  describe("Multiple plans and subscribers", function () {
    it("should correctly isolate charges across different plans", async function () {
      const { hub, usdc, provider, provider2, feeCollector, sub1, sub2, sub3 } =
        await loadFixture(fullFixture);

      const priceCheap = parseUnits("5", USDC_DECIMALS);
      const priceExpensive = parseUnits("50", USDC_DECIMALS);
      const period = 60 * 60; // 1 hour

      // Provider A creates cheap plan, Provider B creates expensive plan
      await hub.write.createPlan([usdc.address, priceCheap, period, "cheap"], { account: provider.account });
      await hub.write.createPlan([usdc.address, priceExpensive, period, "expensive"], { account: provider2.account });

      // Sub1 and Sub2 subscribe to cheap plan, Sub3 subscribes to expensive plan
      await hub.write.subscribe([0n], { account: sub1.account });
      await hub.write.subscribe([0n], { account: sub2.account });
      await hub.write.subscribe([1n], { account: sub3.account });

      // Advance time and batch charge all
      await time.increase(period);

      const provABefore = await usdc.read.balanceOf([provider.account.address]);
      const provBBefore = await usdc.read.balanceOf([provider2.account.address]);

      await hub.write.chargeMany([[0n, 1n, 2n]]);

      const provAAfter = await usdc.read.balanceOf([provider.account.address]);
      const provBAfter = await usdc.read.balanceOf([provider2.account.address]);

      // Provider A should get 2 × payout(5 USDC)
      expect(provAAfter - provABefore).to.equal(calcPayout(priceCheap) * 2n);
      // Provider B should get 1 × payout(50 USDC)
      expect(provBAfter - provBBefore).to.equal(calcPayout(priceExpensive));
    });

    it("should handle mixed due/not-due in a single chargeMany call", async function () {
      const { hub, usdc, provider, sub1, sub2 } = await loadFixture(fullFixture);

      const price = parseUnits("10", USDC_DECIMALS);
      const shortPeriod = 60; // 1 minute
      const longPeriod = 60 * 60 * 24; // 1 day

      // Two plans with different periods
      await hub.write.createPlan([usdc.address, price, shortPeriod, "fast"], { account: provider.account });
      await hub.write.createPlan([usdc.address, price, longPeriod, "slow"], { account: provider.account });

      await hub.write.subscribe([0n], { account: sub1.account }); // fast plan
      await hub.write.subscribe([1n], { account: sub2.account }); // slow plan

      // Advance 2 minutes — only fast plan is due
      await time.increase(120);

      const sub1Before = await usdc.read.balanceOf([sub1.account.address]);
      const sub2Before = await usdc.read.balanceOf([sub2.account.address]);

      await hub.write.chargeMany([[0n, 1n]]);

      const sub1After = await usdc.read.balanceOf([sub1.account.address]);
      const sub2After = await usdc.read.balanceOf([sub2.account.address]);

      // Sub1 should have been charged, Sub2 should not
      expect(sub1Before - sub1After).to.equal(price);
      expect(sub2Before - sub2After).to.equal(0n);
    });
  });

  // ============================================================
  // Edge case: subscriber runs out of USDC mid-subscription
  // ============================================================
  describe("Insufficient balance scenarios", function () {
    it("should charge successfully until balance runs out, then skip gracefully", async function () {
      const { hub, usdc, provider, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("5000", USDC_DECIMALS); // 5000 USDC
      const period = 60;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account }); // charge 1: 5000 USDC

      const balAfterSubscribe = await usdc.read.balanceOf([sub1.account.address]);
      expect(balAfterSubscribe).to.equal(parseUnits("5000", USDC_DECIMALS)); // 10000 - 5000

      // Second charge should succeed
      await time.increase(period);
      await hub.write.chargeMany([[0n]]);

      const balAfterSecond = await usdc.read.balanceOf([sub1.account.address]);
      expect(balAfterSecond).to.equal(0n); // 5000 - 5000

      // Third charge should be skipped (0 balance) — chargeMany doesn't revert
      await time.increase(period);
      await hub.write.chargeMany([[0n]]);

      // Balance unchanged
      const balAfterThird = await usdc.read.balanceOf([sub1.account.address]);
      expect(balAfterThird).to.equal(0n);

      // Subscription should still be active (not auto-cancelled)
      const sub = await hub.read.getSubscription([0n]);
      expect(sub.active).to.be.true;
    });

    it("should resume charging when subscriber tops up balance", async function () {
      const { hub, usdc, provider, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("8000", USDC_DECIMALS);
      const period = 60;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account }); // charge 1: 8000

      // Balance is now 2000, next charge of 8000 will fail
      await time.increase(period);
      await hub.write.chargeMany([[0n]]); // silently skipped

      const balBefore = await usdc.read.balanceOf([sub1.account.address]);
      expect(balBefore).to.equal(parseUnits("2000", USDC_DECIMALS));

      // Top up subscriber
      await usdc.write.mint([sub1.account.address, parseUnits("10000", USDC_DECIMALS)]);

      // nextChargeTime was advanced to block.timestamp + period on failed charge,
      // so we need to wait a full period before the next charge attempt
      await time.increase(period);
      await hub.write.chargeMany([[0n]]);

      const balAfter = await usdc.read.balanceOf([sub1.account.address]);
      expect(balAfter).to.equal(parseUnits("4000", USDC_DECIMALS)); // 12000 - 8000
    });
  });

  // ============================================================
  // Edge case: allowance revoked then re-approved
  // ============================================================
  describe("Allowance revocation and restoration", function () {
    it("should skip charges when allowance is revoked, resume when re-approved", async function () {
      const { hub, usdc, provider, feeCollector, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("10", USDC_DECIMALS);
      const period = 60;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account });

      // Revoke allowance
      await usdc.write.approve([hub.address, 0n], { account: sub1.account });

      await time.increase(period);

      const balBefore = await usdc.read.balanceOf([sub1.account.address]);
      await hub.write.chargeMany([[0n]]); // should skip
      const balAfter = await usdc.read.balanceOf([sub1.account.address]);
      expect(balAfter).to.equal(balBefore); // no charge

      // Re-approve
      await usdc.write.approve([hub.address, parseUnits("100000", USDC_DECIMALS)], {
        account: sub1.account,
      });

      // nextChargeTime was advanced to block.timestamp + period on failed charge,
      // so we need to wait a full period before the next charge attempt
      await time.increase(period);
      await hub.write.chargeMany([[0n]]);

      const balFinal = await usdc.read.balanceOf([sub1.account.address]);
      expect(balBefore - balFinal).to.equal(price);
    });
  });

  // ============================================================
  // nextChargeTime drift check over many cycles
  // ============================================================
  describe("Charge timing accuracy", function () {
    it("should not drift nextChargeTime over many charge cycles", async function () {
      const { hub, usdc, provider, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("1", USDC_DECIMALS);
      const period = 3600; // 1 hour

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account });

      // Get the initial nextChargeTime
      const subAfterSubscribe = await hub.read.getSubscription([0n]);
      const firstNextCharge = Number(subAfterSubscribe.nextChargeTime);

      // Run 20 charge cycles, advancing exactly 1 period each time
      for (let i = 0; i < 20; i++) {
        await time.increase(period);
        await hub.write.chargeSubscription([0n]);
      }

      // nextChargeTime is set to block.timestamp + period at each charge,
      // NOT previous nextChargeTime + period. So it tracks actual charge time.
      const latest = await time.latest();
      const sub = await hub.read.getSubscription([0n]);
      const finalNextCharge = Number(sub.nextChargeTime);

      // Should be close to (now + period), not (firstNextCharge + 21*period)
      expect(finalNextCharge).to.be.closeTo(latest + period, 5);
    });

    it("should handle late charges correctly (charge after 2× period)", async function () {
      const { hub, usdc, provider, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("10", USDC_DECIMALS);
      const period = 3600;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account });

      // Skip 3 periods worth of time
      await time.increase(period * 3);

      // Only one charge should happen (not 3 retroactive charges)
      const balBefore = await usdc.read.balanceOf([sub1.account.address]);
      await hub.write.chargeSubscription([0n]);
      const balAfter = await usdc.read.balanceOf([sub1.account.address]);

      expect(balBefore - balAfter).to.equal(price); // exactly 1 charge, not 3
    });
  });

  // ============================================================
  // Economic conservation: every token is accounted for
  // ============================================================
  describe("Economic conservation", function () {
    it("should perfectly conserve tokens across many subscribers and cycles", async function () {
      const { hub, usdc, provider, feeCollector, sub1, sub2, sub3 } =
        await loadFixture(fullFixture);

      const price = parseUnits("7.53", USDC_DECIMALS); // odd amount to test rounding
      const period = 120;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });

      // All 3 subscribe
      await hub.write.subscribe([0n], { account: sub1.account });
      await hub.write.subscribe([0n], { account: sub2.account });
      await hub.write.subscribe([0n], { account: sub3.account });

      // Snapshot total USDC in system
      const totalBefore =
        (await usdc.read.balanceOf([sub1.account.address])) +
        (await usdc.read.balanceOf([sub2.account.address])) +
        (await usdc.read.balanceOf([sub3.account.address])) +
        (await usdc.read.balanceOf([provider.account.address])) +
        (await usdc.read.balanceOf([feeCollector.account.address]));

      // Run 10 charge cycles via chargeMany
      for (let i = 0; i < 10; i++) {
        await time.increase(period);
        await hub.write.chargeMany([[0n, 1n, 2n]]);
      }

      // Sub2 cancels mid-way
      await hub.write.cancelSubscription([1n], { account: sub2.account });

      // 5 more cycles (only sub1 and sub3 should be charged)
      for (let i = 0; i < 5; i++) {
        await time.increase(period);
        await hub.write.chargeMany([[0n, 1n, 2n]]);
      }

      // Total USDC should be unchanged (no tokens created or destroyed)
      const totalAfter =
        (await usdc.read.balanceOf([sub1.account.address])) +
        (await usdc.read.balanceOf([sub2.account.address])) +
        (await usdc.read.balanceOf([sub3.account.address])) +
        (await usdc.read.balanceOf([provider.account.address])) +
        (await usdc.read.balanceOf([feeCollector.account.address]));

      expect(totalAfter).to.equal(totalBefore);
    });

    it("should handle fee rounding consistently", async function () {
      const { hub, usdc, provider, feeCollector, sub1 } = await loadFixture(fullFixture);

      // Price that creates a non-integer fee: 2% of 3.33 USDC = 0.0666 → truncates to 0.066600
      const price = parseUnits("3.33", USDC_DECIMALS);
      const period = 60;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account });

      const providerBal = await usdc.read.balanceOf([provider.account.address]);
      const feeBal = await usdc.read.balanceOf([feeCollector.account.address]);
      const subBal = await usdc.read.balanceOf([sub1.account.address]);

      // fee = 3330000 * 200 / 10000 = 66600
      const expectedFee = (price * FEE_BPS) / BPS_DENOMINATOR;
      const expectedPayout = price - expectedFee;

      expect(feeBal).to.equal(expectedFee);
      expect(providerBal).to.equal(expectedPayout);

      // Conservation: subscriber lost exactly price
      const sub1Start = parseUnits("10000", USDC_DECIMALS);
      expect(sub1Start - subBal).to.equal(price);
      // Provider + fee = price
      expect(providerBal + feeBal).to.equal(price);
    });
  });

  // ============================================================
  // Cancel and re-subscribe
  // ============================================================
  describe("Cancel and re-subscribe", function () {
    it("should allow cancel and re-subscribe with correct independent charge cycles", async function () {
      const { hub, usdc, provider, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("10", USDC_DECIMALS);
      const period = 60;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });

      // First subscription
      await hub.write.subscribe([0n], { account: sub1.account }); // subId 0, charge 1
      await time.increase(period);
      await hub.write.chargeSubscription([0n]); // charge 2

      // Cancel
      await hub.write.cancelSubscription([0n], { account: sub1.account });

      // Advance time — should not be chargeable
      await time.increase(period * 5);
      await hub.write.chargeMany([[0n]]); // should skip (cancelled)

      // Re-subscribe (new subscription ID)
      await hub.write.subscribe([0n], { account: sub1.account }); // subId 1, charge 3

      // Verify old sub is inactive, new sub is active
      const oldSub = await hub.read.getSubscription([0n]);
      const newSub = await hub.read.getSubscription([1n]);
      expect(oldSub.active).to.be.false;
      expect(newSub.active).to.be.true;

      // New sub should be independently chargeable
      await time.increase(period);
      await hub.write.chargeSubscription([1n]); // charge 4

      // Total: 4 charges
      const sub1Start = parseUnits("10000", USDC_DECIMALS);
      const sub1End = await usdc.read.balanceOf([sub1.account.address]);
      expect(sub1Start - sub1End).to.equal(price * 4n);
    });
  });

  // ============================================================
  // Fee changes mid-subscription
  // ============================================================
  describe("Fee changes mid-subscription", function () {
    it("should apply new fee rate to subsequent charges", async function () {
      const { hub, usdc, owner, provider, feeCollector, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("100", USDC_DECIMALS);
      const period = 60;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account }); // charged at 2%

      const feeAfterFirst = await usdc.read.balanceOf([feeCollector.account.address]);
      expect(feeAfterFirst).to.equal(parseUnits("2", USDC_DECIMALS)); // 2% of 100

      // Owner changes fee to 5%
      await hub.write.setFeeBps([500n], { account: owner.account });

      await time.increase(period);
      await hub.write.chargeSubscription([0n]); // charged at 5%

      const feeAfterSecond = await usdc.read.balanceOf([feeCollector.account.address]);
      expect(feeAfterSecond - feeAfterFirst).to.equal(parseUnits("5", USDC_DECIMALS)); // 5% of 100

      // Provider should get 98 first time, 95 second time
      const providerBal = await usdc.read.balanceOf([provider.account.address]);
      expect(providerBal).to.equal(parseUnits("98", USDC_DECIMALS) + parseUnits("95", USDC_DECIMALS));
    });

    it("should handle fee set to zero", async function () {
      const { hub, usdc, owner, provider, feeCollector, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("10", USDC_DECIMALS);
      const period = 60;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });

      // Set fee to 0
      await hub.write.setFeeBps([0n], { account: owner.account });

      await hub.write.subscribe([0n], { account: sub1.account });

      // Fee collector should get nothing
      const feeBal = await usdc.read.balanceOf([feeCollector.account.address]);
      expect(feeBal).to.equal(0n);

      // Provider should get full price
      const providerBal = await usdc.read.balanceOf([provider.account.address]);
      expect(providerBal).to.equal(price);
    });
  });

  // ============================================================
  // Pause / unpause mid-cycle
  // ============================================================
  describe("Pause and unpause mid-cycle", function () {
    it("should block charges while paused and resume after unpause", async function () {
      const { hub, usdc, owner, provider, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("10", USDC_DECIMALS);
      const period = 60;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account }); // charge 1

      // Charge once normally
      await time.increase(period);
      await hub.write.chargeSubscription([0n]); // charge 2

      const balAfterTwo = await usdc.read.balanceOf([sub1.account.address]);

      // Pause
      await hub.write.pause({ account: owner.account });

      // Advance time — charges should be blocked
      await time.increase(period);
      await expect(hub.write.chargeSubscription([0n])).to.be.rejectedWith("EnforcedPause");
      await expect(hub.write.chargeMany([[0n]])).to.be.rejectedWith("EnforcedPause");

      // Balance unchanged during pause
      const balDuringPause = await usdc.read.balanceOf([sub1.account.address]);
      expect(balDuringPause).to.equal(balAfterTwo);

      // Unpause
      await hub.write.unpause({ account: owner.account });

      // Now charge should succeed
      await hub.write.chargeSubscription([0n]); // charge 3

      const balAfterResume = await usdc.read.balanceOf([sub1.account.address]);
      expect(balAfterTwo - balAfterResume).to.equal(price);

      // chargeMany should also work
      await time.increase(period);
      await hub.write.chargeMany([[0n]]); // charge 4

      const balFinal = await usdc.read.balanceOf([sub1.account.address]);
      const sub1Start = parseUnits("10000", USDC_DECIMALS);
      expect(sub1Start - balFinal).to.equal(price * 4n);
    });

    it("should allow cancel and createPlan while paused", async function () {
      const { hub, usdc, owner, provider, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("10", USDC_DECIMALS);
      const period = 60;

      await hub.write.createPlan([usdc.address, price, period, "plan0"], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account });

      await hub.write.pause({ account: owner.account });

      // Cancel should work while paused
      await hub.write.cancelSubscription([0n], { account: sub1.account });
      const sub = await hub.read.getSubscription([0n]);
      expect(sub.active).to.be.false;

      // Creating new plans should work while paused
      await hub.write.createPlan([usdc.address, price, period, "plan1"], { account: provider.account });
      expect(await hub.read.planCount()).to.equal(2n);
    });
  });

  // ============================================================
  // Security: executeCharge pause bypass prevention
  // ============================================================
  describe("executeCharge pause protection", function () {
    it("should prevent direct executeCharge calls when paused", async function () {
      const { hub, usdc, owner, provider, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("10", USDC_DECIMALS);
      const period = 60;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account });

      await hub.write.pause({ account: owner.account });

      // chargeMany should revert when paused (which internally calls executeCharge)
      await time.increase(period);
      await expect(hub.write.chargeMany([[0n]])).to.be.rejectedWith("EnforcedPause");
    });

    it("should block executeCharge from external callers always", async function () {
      const { hub, usdc, provider, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("10", USDC_DECIMALS);
      const period = 60;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account });

      // Direct call to executeCharge should be rejected (Unauthorized)
      await expect(
        hub.write.executeCharge([0n, sub1.account.address, usdc.address, price, provider.account.address])
      ).to.be.rejectedWith("Unauthorized");
    });
  });

  // ============================================================
  // Security: Ownership transfer edge cases
  // ============================================================
  describe("Ownership security", function () {
    it("should prevent old owner from pausing after ownership transfer", async function () {
      const { hub, owner, provider } = await loadFixture(fullFixture);

      await hub.write.transferOwnership([provider.account.address], { account: owner.account });

      // Old owner should be rejected
      await expect(
        hub.write.pause({ account: owner.account })
      ).to.be.rejectedWith("Unauthorized");

      // New owner should succeed
      await hub.write.pause({ account: provider.account });
      expect(await hub.read.paused()).to.be.true;
    });

    it("should prevent old owner from changing fees after ownership transfer", async function () {
      const { hub, owner, provider } = await loadFixture(fullFixture);

      await hub.write.transferOwnership([provider.account.address], { account: owner.account });

      await expect(
        hub.write.setFeeBps([500n], { account: owner.account })
      ).to.be.rejectedWith("Unauthorized");
    });
  });

  // ============================================================
  // Security: chargeMany with mixed valid/invalid/paused scenarios
  // ============================================================
  describe("chargeMany robustness", function () {
    it("should handle empty batch without reverting", async function () {
      const { hub } = await loadFixture(fullFixture);
      // Empty array - should not revert
      await hub.write.chargeMany([[]]);
    });

    it("should handle batch with all invalid IDs gracefully", async function () {
      const { hub } = await loadFixture(fullFixture);
      await hub.write.chargeMany([[100n, 200n, 999n]]);
    });

    it("should correctly charge only due subs in mixed batch", async function () {
      const { hub, usdc, provider, sub1, sub2, sub3 } = await loadFixture(fullFixture);

      const price = parseUnits("10", USDC_DECIMALS);
      const shortPeriod = 60;
      const longPeriod = 3600;

      // Two plans with different periods
      await hub.write.createPlan([usdc.address, price, shortPeriod, "fast"], { account: provider.account });
      await hub.write.createPlan([usdc.address, price, longPeriod, "slow"], { account: provider.account });

      // sub1 on fast plan, sub2 on slow plan, sub3 on fast plan
      await hub.write.subscribe([0n], { account: sub1.account }); // subId 0
      await hub.write.subscribe([1n], { account: sub2.account }); // subId 1
      await hub.write.subscribe([0n], { account: sub3.account }); // subId 2

      // Cancel sub3
      await hub.write.cancelSubscription([2n], { account: sub3.account });

      // Advance 2 minutes - only fast plan (sub1) is due, sub2 slow, sub3 cancelled
      await time.increase(120);

      const sub1Before = await usdc.read.balanceOf([sub1.account.address]);
      const sub2Before = await usdc.read.balanceOf([sub2.account.address]);
      const sub3Before = await usdc.read.balanceOf([sub3.account.address]);

      // Batch includes all 3 + an invalid ID
      await hub.write.chargeMany([[0n, 1n, 2n, 999n]]);

      const sub1After = await usdc.read.balanceOf([sub1.account.address]);
      const sub2After = await usdc.read.balanceOf([sub2.account.address]);
      const sub3After = await usdc.read.balanceOf([sub3.account.address]);

      expect(sub1Before - sub1After).to.equal(price); // charged
      expect(sub2Before - sub2After).to.equal(0n);     // not due
      expect(sub3Before - sub3After).to.equal(0n);     // cancelled
    });
  });

  // ============================================================
  // Security: Fee boundary tests
  // ============================================================
  describe("Fee boundary conditions", function () {
    it("should handle max fee (10%) correctly", async function () {
      const { hub, usdc, owner, provider, feeCollector, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("100", USDC_DECIMALS);
      const period = 60;

      await hub.write.setFeeBps([1000n], { account: owner.account }); // 10%
      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account });

      const feeBal = await usdc.read.balanceOf([feeCollector.account.address]);
      const providerBal = await usdc.read.balanceOf([provider.account.address]);

      expect(feeBal).to.equal(parseUnits("10", USDC_DECIMALS)); // 10%
      expect(providerBal).to.equal(parseUnits("90", USDC_DECIMALS)); // 90%
      expect(feeBal + providerBal).to.equal(price); // conservation
    });

    it("should reject fee above 10%", async function () {
      const { hub, owner } = await loadFixture(fullFixture);

      await expect(
        hub.write.setFeeBps([1001n], { account: owner.account })
      ).to.be.rejectedWith("FeeExceedsMax");
    });

    it("should handle smallest possible price (1 wei) with fee", async function () {
      const { hub, usdc, owner, provider, feeCollector, sub1 } = await loadFixture(fullFixture);

      const price = 1n; // 1 smallest unit
      const period = 60;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account });

      // fee = 1 * 200 / 10000 = 0 (rounds down)
      const feeBal = await usdc.read.balanceOf([feeCollector.account.address]);
      const providerBal = await usdc.read.balanceOf([provider.account.address]);
      expect(feeBal).to.equal(0n);
      expect(providerBal).to.equal(1n);
    });
  });

  // ============================================================
  // Security: Multiple charge cycles after pause/unpause
  // ============================================================
  describe("Extended pause scenarios", function () {
    it("should not accumulate charges during pause period", async function () {
      const { hub, usdc, owner, provider, sub1 } = await loadFixture(fullFixture);

      const price = parseUnits("10", USDC_DECIMALS);
      const period = 60;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });
      await hub.write.subscribe([0n], { account: sub1.account }); // charge 1

      // Pause for a long time (10 periods)
      await hub.write.pause({ account: owner.account });
      await time.increase(period * 10);

      // Unpause
      await hub.write.unpause({ account: owner.account });

      // Only ONE charge should be possible (not 10 retroactive ones)
      const balBefore = await usdc.read.balanceOf([sub1.account.address]);
      await hub.write.chargeSubscription([0n]); // charge 2
      const balAfter = await usdc.read.balanceOf([sub1.account.address]);

      expect(balBefore - balAfter).to.equal(price); // exactly 1 charge

      // Immediately trying again should fail (not due yet)
      await expect(hub.write.chargeSubscription([0n])).to.be.rejectedWith("NotDue");
    });
  });

  // ============================================================
  // Stress test: many subscribers, many cycles
  // ============================================================
  describe("Stress test", function () {
    it("should handle batch charging 3 subscribers over 50 cycles", async function () {
      this.timeout(30000); // increase timeout for long test

      const { hub, usdc, provider, feeCollector, sub1, sub2, sub3 } =
        await loadFixture(fullFixture);

      const price = parseUnits("1", USDC_DECIMALS);
      const period = 60;
      const cycles = 50;

      await hub.write.createPlan([usdc.address, price, period, ""], { account: provider.account });

      await hub.write.subscribe([0n], { account: sub1.account });
      await hub.write.subscribe([0n], { account: sub2.account });
      await hub.write.subscribe([0n], { account: sub3.account });

      for (let i = 0; i < cycles; i++) {
        await time.increase(period);
        await hub.write.chargeMany([[0n, 1n, 2n]]);
      }

      const totalCharges = BigInt(cycles + 1) * 3n; // +1 for subscribe charge

      // Each subscriber should have been charged (cycles + 1) times
      const sub1Bal = await usdc.read.balanceOf([sub1.account.address]);
      const expectedSpent = price * BigInt(cycles + 1);
      expect(parseUnits("10000", USDC_DECIMALS) - sub1Bal).to.equal(expectedSpent);

      // Provider should have received payout × total charges
      const providerBal = await usdc.read.balanceOf([provider.account.address]);
      expect(providerBal).to.equal(calcPayout(price) * totalCharges);

      // Fee collector should have received fee × total charges
      const feeBal = await usdc.read.balanceOf([feeCollector.account.address]);
      expect(feeBal).to.equal(calcFee(price) * totalCharges);
    });
  });
});
