import { expect } from "chai";
import {
  loadFixture,
  time,
} from "@nomicfoundation/hardhat-toolbox/network-helpers";
import hre from "hardhat";
import { parseUnits } from "viem";

describe("SubscriptionsHub", function () {
  const USDC_DECIMALS = 6;
  const PRICE = parseUnits("10", USDC_DECIMALS); // 10 USDC
  const PERIOD = 30 * 24 * 60 * 60; // 30 days in seconds
  const FEE_BPS = 200n; // 2%

  async function deployFixture() {
    const [owner, feeCollector, provider, subscriber, subscriber2] =
      await hre.viem.getWalletClients();
    const publicClient = await hre.viem.getPublicClient();

    const usdc = await hre.viem.deployContract("MockUSDC");
    const hub = await hre.viem.deployContract("SubscriptionsHub", [
      FEE_BPS,
      feeCollector.account.address,
    ]);

    // Mint USDC to subscribers
    const mintAmount = parseUnits("10000", USDC_DECIMALS);
    await usdc.write.mint([subscriber.account.address, mintAmount]);
    await usdc.write.mint([subscriber2.account.address, mintAmount]);

    // Approve hub to spend USDC
    const approveAmount = parseUnits("100000", USDC_DECIMALS);
    await usdc.write.approve([hub.address, approveAmount], {
      account: subscriber.account,
    });
    await usdc.write.approve([hub.address, approveAmount], {
      account: subscriber2.account,
    });

    return {
      hub,
      usdc,
      owner,
      feeCollector,
      provider,
      subscriber,
      subscriber2,
      publicClient,
    };
  }

  async function fixtureWithPlan() {
    const fixture = await deployFixture();
    const { hub, usdc, provider } = fixture;

    await hub.write.createPlan(
      [usdc.address, BigInt(PRICE), PERIOD, "ipfs://plan-metadata"],
      { account: provider.account }
    );

    return { ...fixture, planId: 0n };
  }

  async function fixtureWithSubscription() {
    const fixture = await fixtureWithPlan();
    const { hub, subscriber } = fixture;

    await hub.write.subscribe([0n], { account: subscriber.account });

    return { ...fixture, subId: 0n };
  }

  describe("Deployment", function () {
    it("Should set the correct owner", async function () {
      const { hub, owner } = await loadFixture(deployFixture);
      const contractOwner = await hub.read.owner();
      expect(contractOwner.toLowerCase()).to.equal(
        owner.account.address.toLowerCase()
      );
    });

    it("Should set the correct fee", async function () {
      const { hub } = await loadFixture(deployFixture);
      expect(await hub.read.feeBps()).to.equal(FEE_BPS);
    });

    it("Should set the correct fee collector", async function () {
      const { hub, feeCollector } = await loadFixture(deployFixture);
      const collector = await hub.read.feeCollector();
      expect(collector.toLowerCase()).to.equal(
        feeCollector.account.address.toLowerCase()
      );
    });

    it("Should reject fee above MAX_FEE_BPS", async function () {
      const [, feeCollector] = await hre.viem.getWalletClients();
      await expect(
        hre.viem.deployContract("SubscriptionsHub", [
          1001n,
          feeCollector.account.address,
        ])
      ).to.be.rejectedWith("FeeExceedsMax");
    });

    it("Should reject zero fee collector address", async function () {
      await expect(
        hre.viem.deployContract("SubscriptionsHub", [
          200n,
          "0x0000000000000000000000000000000000000000",
        ])
      ).to.be.rejectedWith("ZeroAddress");
    });
  });

  describe("createPlan", function () {
    it("Should create a plan and store it correctly", async function () {
      const { hub, usdc, provider } = await loadFixture(deployFixture);

      await hub.write.createPlan(
        [usdc.address, BigInt(PRICE), PERIOD, "ipfs://metadata"],
        { account: provider.account }
      );

      const plan = await hub.read.getPlan([0n]);
      expect(plan.provider.toLowerCase()).to.equal(
        provider.account.address.toLowerCase()
      );
      expect(plan.token.toLowerCase()).to.equal(usdc.address.toLowerCase());
      expect(plan.price).to.equal(BigInt(PRICE));
      expect(plan.period).to.equal(PERIOD);
      expect(plan.active).to.be.true;
      expect(plan.metadataURI).to.equal("ipfs://metadata");
    });

    it("Should emit PlanCreated event", async function () {
      const { hub, usdc, provider, publicClient } =
        await loadFixture(deployFixture);

      const hash = await hub.write.createPlan(
        [usdc.address, BigInt(PRICE), PERIOD, "ipfs://metadata"],
        { account: provider.account }
      );
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      expect(receipt.logs.length).to.be.greaterThan(0);
    });

    it("Should increment planCount", async function () {
      const { hub, usdc, provider } = await loadFixture(deployFixture);

      expect(await hub.read.planCount()).to.equal(0n);

      await hub.write.createPlan(
        [usdc.address, BigInt(PRICE), PERIOD, "ipfs://1"],
        { account: provider.account }
      );
      expect(await hub.read.planCount()).to.equal(1n);

      await hub.write.createPlan(
        [usdc.address, BigInt(PRICE), PERIOD, "ipfs://2"],
        { account: provider.account }
      );
      expect(await hub.read.planCount()).to.equal(2n);
    });

    it("Should reject zero token address", async function () {
      const { hub, provider } = await loadFixture(deployFixture);

      await expect(
        hub.write.createPlan(
          [
            "0x0000000000000000000000000000000000000000",
            BigInt(PRICE),
            PERIOD,
            "ipfs://metadata",
          ],
          { account: provider.account }
        )
      ).to.be.rejectedWith("ZeroAddress");
    });

    it("Should reject zero price", async function () {
      const { hub, usdc, provider } = await loadFixture(deployFixture);

      await expect(
        hub.write.createPlan([usdc.address, 0n, PERIOD, "ipfs://metadata"], {
          account: provider.account,
        })
      ).to.be.rejectedWith("InvalidPlan");
    });

    it("Should reject zero period", async function () {
      const { hub, usdc, provider } = await loadFixture(deployFixture);

      await expect(
        hub.write.createPlan(
          [usdc.address, BigInt(PRICE), 0, "ipfs://metadata"],
          { account: provider.account }
        )
      ).to.be.rejectedWith("InvalidPlan");
    });
  });

  describe("updatePlan", function () {
    it("Should allow provider to deactivate plan", async function () {
      const { hub, provider } = await loadFixture(fixtureWithPlan);

      await hub.write.updatePlan([0n, false, "ipfs://updated"], {
        account: provider.account,
      });

      const plan = await hub.read.getPlan([0n]);
      expect(plan.active).to.be.false;
      expect(plan.metadataURI).to.equal("ipfs://updated");
    });

    it("Should reject non-provider", async function () {
      const { hub, subscriber } = await loadFixture(fixtureWithPlan);

      await expect(
        hub.write.updatePlan([0n, false, "ipfs://hacked"], {
          account: subscriber.account,
        })
      ).to.be.rejectedWith("Unauthorized");
    });

    it("Should emit PlanUpdated event", async function () {
      const { hub, provider, publicClient } =
        await loadFixture(fixtureWithPlan);

      const hash = await hub.write.updatePlan([0n, false, "ipfs://updated"], {
        account: provider.account,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      expect(receipt.logs.length).to.be.greaterThan(0);
    });
  });

  describe("subscribe", function () {
    it("Should pull first charge and set nextChargeTime", async function () {
      const { hub, usdc, subscriber, provider, feeCollector, publicClient } =
        await loadFixture(fixtureWithPlan);

      const providerBalBefore = await usdc.read.balanceOf([
        provider.account.address,
      ]);
      const feeBalBefore = await usdc.read.balanceOf([
        feeCollector.account.address,
      ]);

      await hub.write.subscribe([0n], { account: subscriber.account });

      const providerBalAfter = await usdc.read.balanceOf([
        provider.account.address,
      ]);
      const feeBalAfter = await usdc.read.balanceOf([
        feeCollector.account.address,
      ]);

      // 2% of 10 USDC = 0.2 USDC
      const expectedFee = parseUnits("0.2", USDC_DECIMALS);
      const expectedPayout = BigInt(PRICE) - expectedFee;

      expect(providerBalAfter - providerBalBefore).to.equal(expectedPayout);
      expect(feeBalAfter - feeBalBefore).to.equal(expectedFee);

      // Check subscription data
      const sub = await hub.read.getSubscription([0n]);
      expect(sub.planId).to.equal(0n);
      expect(sub.subscriber.toLowerCase()).to.equal(
        subscriber.account.address.toLowerCase()
      );
      expect(sub.active).to.be.true;
    });

    it("Should emit Subscribed event", async function () {
      const { hub, subscriber, publicClient } =
        await loadFixture(fixtureWithPlan);

      const hash = await hub.write.subscribe([0n], {
        account: subscriber.account,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      expect(receipt.logs.length).to.be.greaterThan(0);
    });

    it("Should reject inactive plan", async function () {
      const { hub, provider, subscriber } =
        await loadFixture(fixtureWithPlan);

      await hub.write.updatePlan([0n, false, "ipfs://deactivated"], {
        account: provider.account,
      });

      await expect(
        hub.write.subscribe([0n], { account: subscriber.account })
      ).to.be.rejectedWith("PlanNotActive");
    });

    it("Should reject duplicate active subscription", async function () {
      const { hub, subscriber } = await loadFixture(fixtureWithPlan);

      await hub.write.subscribe([0n], { account: subscriber.account });

      await expect(
        hub.write.subscribe([0n], { account: subscriber.account })
      ).to.be.rejectedWith("AlreadySubscribed");
    });

    it("Should allow re-subscribe after cancellation", async function () {
      const { hub, subscriber } = await loadFixture(fixtureWithPlan);

      await hub.write.subscribe([0n], { account: subscriber.account });
      await hub.write.cancelSubscription([0n], {
        account: subscriber.account,
      });

      // Should succeed — old sub is inactive
      await hub.write.subscribe([0n], { account: subscriber.account });

      const sub = await hub.read.getSubscription([1n]);
      expect(sub.active).to.be.true;
    });

    it("Should reject if insufficient allowance", async function () {
      const { hub, usdc, provider, owner } =
        await loadFixture(fixtureWithPlan);

      // owner has no USDC and no allowance
      await expect(
        hub.write.subscribe([0n], { account: owner.account })
      ).to.be.rejected;
    });
  });

  describe("cancelSubscription", function () {
    it("Should set subscription inactive", async function () {
      const { hub, subscriber } = await loadFixture(fixtureWithSubscription);

      await hub.write.cancelSubscription([0n], {
        account: subscriber.account,
      });

      const sub = await hub.read.getSubscription([0n]);
      expect(sub.active).to.be.false;
    });

    it("Should emit SubscriptionCancelled event", async function () {
      const { hub, subscriber, publicClient } =
        await loadFixture(fixtureWithSubscription);

      const hash = await hub.write.cancelSubscription([0n], {
        account: subscriber.account,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      expect(receipt.logs.length).to.be.greaterThan(0);
    });

    it("Should reject non-subscriber", async function () {
      const { hub, provider } = await loadFixture(fixtureWithSubscription);

      await expect(
        hub.write.cancelSubscription([0n], { account: provider.account })
      ).to.be.rejectedWith("NotSubscriber");
    });

    it("Should reject already cancelled subscription", async function () {
      const { hub, subscriber } = await loadFixture(fixtureWithSubscription);

      await hub.write.cancelSubscription([0n], {
        account: subscriber.account,
      });

      await expect(
        hub.write.cancelSubscription([0n], { account: subscriber.account })
      ).to.be.rejectedWith("SubscriptionNotActive");
    });
  });

  describe("chargeSubscription", function () {
    it("Should charge after period elapsed", async function () {
      const { hub, usdc, subscriber, provider, feeCollector } =
        await loadFixture(fixtureWithSubscription);

      // Advance time past the period
      await time.increase(PERIOD);

      const providerBalBefore = await usdc.read.balanceOf([
        provider.account.address,
      ]);

      await hub.write.chargeSubscription([0n]);

      const providerBalAfter = await usdc.read.balanceOf([
        provider.account.address,
      ]);

      const expectedFee = parseUnits("0.2", USDC_DECIMALS);
      const expectedPayout = BigInt(PRICE) - expectedFee;
      expect(providerBalAfter - providerBalBefore).to.equal(expectedPayout);
    });

    it("Should update nextChargeTime after charge", async function () {
      const { hub } = await loadFixture(fixtureWithSubscription);

      await time.increase(PERIOD);
      await hub.write.chargeSubscription([0n]);

      const sub = await hub.read.getSubscription([0n]);
      // nextChargeTime should be ~now + period
      const latest = await time.latest();
      expect(Number(sub.nextChargeTime)).to.be.closeTo(
        latest + PERIOD,
        5
      );
    });

    it("Should revert if not due", async function () {
      const { hub } = await loadFixture(fixtureWithSubscription);

      // Don't advance time — still within first period
      await expect(hub.write.chargeSubscription([0n])).to.be.rejectedWith(
        "NotDue"
      );
    });

    it("Should revert if not active", async function () {
      const { hub, subscriber } = await loadFixture(fixtureWithSubscription);

      await hub.write.cancelSubscription([0n], {
        account: subscriber.account,
      });
      await time.increase(PERIOD);

      await expect(hub.write.chargeSubscription([0n])).to.be.rejectedWith(
        "SubscriptionNotActive"
      );
    });

    it("Should split fee correctly", async function () {
      const { hub, usdc, feeCollector } =
        await loadFixture(fixtureWithSubscription);

      await time.increase(PERIOD);

      const feeBalBefore = await usdc.read.balanceOf([
        feeCollector.account.address,
      ]);

      await hub.write.chargeSubscription([0n]);

      const feeBalAfter = await usdc.read.balanceOf([
        feeCollector.account.address,
      ]);

      const expectedFee = parseUnits("0.2", USDC_DECIMALS);
      expect(feeBalAfter - feeBalBefore).to.equal(expectedFee);
    });
  });

  describe("chargeMany", function () {
    it("Should batch charge multiple due subscriptions", async function () {
      const { hub, usdc, provider, subscriber, subscriber2 } =
        await loadFixture(fixtureWithPlan);

      await hub.write.subscribe([0n], { account: subscriber.account });
      await hub.write.subscribe([0n], { account: subscriber2.account });

      await time.increase(PERIOD);

      const providerBalBefore = await usdc.read.balanceOf([
        provider.account.address,
      ]);

      await hub.write.chargeMany([[0n, 1n]]);

      const providerBalAfter = await usdc.read.balanceOf([
        provider.account.address,
      ]);

      const expectedFee = parseUnits("0.2", USDC_DECIMALS);
      const expectedPayoutPer = BigInt(PRICE) - expectedFee;
      expect(providerBalAfter - providerBalBefore).to.equal(
        expectedPayoutPer * 2n
      );
    });

    it("Should silently skip inactive subscriptions", async function () {
      const { hub, subscriber } = await loadFixture(fixtureWithSubscription);

      await hub.write.cancelSubscription([0n], {
        account: subscriber.account,
      });
      await time.increase(PERIOD);

      // Should not revert
      await hub.write.chargeMany([[0n]]);
    });

    it("Should silently skip not-yet-due subscriptions", async function () {
      const { hub } = await loadFixture(fixtureWithSubscription);

      // No time advance — not due
      await hub.write.chargeMany([[0n]]);
    });

    it("Should silently skip revoked allowance", async function () {
      const { hub, usdc, subscriber } =
        await loadFixture(fixtureWithSubscription);

      // Revoke allowance
      await usdc.write.approve([hub.address, 0n], {
        account: subscriber.account,
      });
      await time.increase(PERIOD);

      // Should not revert
      await hub.write.chargeMany([[0n]]);
    });

    it("Should silently skip insufficient balance", async function () {
      const { hub, usdc, subscriber, publicClient } =
        await loadFixture(fixtureWithSubscription);

      // Transfer all USDC away
      const balance = await usdc.read.balanceOf([subscriber.account.address]);
      await usdc.write.transfer(
        ["0x0000000000000000000000000000000000000001", balance],
        { account: subscriber.account }
      );

      await time.increase(PERIOD);

      // Should not revert
      await hub.write.chargeMany([[0n]]);
    });

    it("Should emit ChargeFailed on revoked allowance", async function () {
      const { hub, usdc, subscriber, publicClient } =
        await loadFixture(fixtureWithSubscription);

      await usdc.write.approve([hub.address, 0n], {
        account: subscriber.account,
      });
      await time.increase(PERIOD);

      const hash = await hub.write.chargeMany([[0n]]);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      // Should have a ChargeFailed log
      expect(receipt.logs.length).to.be.greaterThan(0);
    });

    it("Should skip invalid subscription IDs", async function () {
      await loadFixture(fixtureWithSubscription);
      const { hub } = await loadFixture(fixtureWithSubscription);

      // ID 999 doesn't exist — should not revert
      await hub.write.chargeMany([[999n]]);
    });
  });

  describe("Admin", function () {
    it("Should update feeBps", async function () {
      const { hub, owner } = await loadFixture(deployFixture);

      await hub.write.setFeeBps([100n], { account: owner.account });
      expect(await hub.read.feeBps()).to.equal(100n);
    });

    it("Should reject feeBps above max", async function () {
      const { hub, owner } = await loadFixture(deployFixture);

      await expect(
        hub.write.setFeeBps([1001n], { account: owner.account })
      ).to.be.rejectedWith("FeeExceedsMax");
    });

    it("Should update feeCollector", async function () {
      const { hub, owner, provider } = await loadFixture(deployFixture);

      await hub.write.setFeeCollector([provider.account.address], {
        account: owner.account,
      });

      const newCollector = await hub.read.feeCollector();
      expect(newCollector.toLowerCase()).to.equal(
        provider.account.address.toLowerCase()
      );
    });

    it("Should reject zero feeCollector", async function () {
      const { hub, owner } = await loadFixture(deployFixture);

      await expect(
        hub.write.setFeeCollector(
          ["0x0000000000000000000000000000000000000000"],
          { account: owner.account }
        )
      ).to.be.rejectedWith("ZeroAddress");
    });

    it("Should transfer ownership", async function () {
      const { hub, owner, provider } = await loadFixture(deployFixture);

      await hub.write.transferOwnership([provider.account.address], {
        account: owner.account,
      });

      const newOwner = await hub.read.owner();
      expect(newOwner.toLowerCase()).to.equal(
        provider.account.address.toLowerCase()
      );
    });

    it("Should restrict setFeeBps to owner", async function () {
      const { hub, subscriber } = await loadFixture(deployFixture);

      await expect(
        hub.write.setFeeBps([100n], { account: subscriber.account })
      ).to.be.rejectedWith("Unauthorized");
    });

    it("Should restrict setFeeCollector to owner", async function () {
      const { hub, subscriber, provider } = await loadFixture(deployFixture);

      await expect(
        hub.write.setFeeCollector([provider.account.address], {
          account: subscriber.account,
        })
      ).to.be.rejectedWith("Unauthorized");
    });

    it("Should restrict transferOwnership to owner", async function () {
      const { hub, subscriber, provider } = await loadFixture(deployFixture);

      await expect(
        hub.write.transferOwnership([provider.account.address], {
          account: subscriber.account,
        })
      ).to.be.rejectedWith("Unauthorized");
    });
  });

  describe("Pausable", function () {
    it("Should allow owner to pause", async function () {
      const { hub, owner } = await loadFixture(deployFixture);

      await hub.write.pause({ account: owner.account });
      expect(await hub.read.paused()).to.be.true;
    });

    it("Should allow owner to unpause", async function () {
      const { hub, owner } = await loadFixture(deployFixture);

      await hub.write.pause({ account: owner.account });
      await hub.write.unpause({ account: owner.account });
      expect(await hub.read.paused()).to.be.false;
    });

    it("Should reject pause from non-owner", async function () {
      const { hub, subscriber } = await loadFixture(deployFixture);

      await expect(
        hub.write.pause({ account: subscriber.account })
      ).to.be.rejectedWith("Unauthorized");
    });

    it("Should reject unpause from non-owner", async function () {
      const { hub, owner, subscriber } = await loadFixture(deployFixture);

      await hub.write.pause({ account: owner.account });
      await expect(
        hub.write.unpause({ account: subscriber.account })
      ).to.be.rejectedWith("Unauthorized");
    });

    it("Should block subscribe when paused", async function () {
      const { hub, owner, subscriber } = await loadFixture(fixtureWithPlan);

      await hub.write.pause({ account: owner.account });
      await expect(
        hub.write.subscribe([0n], { account: subscriber.account })
      ).to.be.rejectedWith("EnforcedPause");
    });

    it("Should block chargeSubscription when paused", async function () {
      const { hub, owner } = await loadFixture(fixtureWithSubscription);

      await time.increase(PERIOD);
      await hub.write.pause({ account: owner.account });
      await expect(
        hub.write.chargeSubscription([0n])
      ).to.be.rejectedWith("EnforcedPause");
    });

    it("Should block chargeMany when paused", async function () {
      const { hub, owner } = await loadFixture(fixtureWithSubscription);

      await time.increase(PERIOD);
      await hub.write.pause({ account: owner.account });
      await expect(
        hub.write.chargeMany([[0n]])
      ).to.be.rejectedWith("EnforcedPause");
    });

    it("Should NOT block cancelSubscription when paused", async function () {
      const { hub, owner, subscriber } = await loadFixture(fixtureWithSubscription);

      await hub.write.pause({ account: owner.account });
      await hub.write.cancelSubscription([0n], { account: subscriber.account });

      const sub = await hub.read.getSubscription([0n]);
      expect(sub.active).to.be.false;
    });

    it("Should NOT block createPlan when paused", async function () {
      const { hub, usdc, owner, provider } = await loadFixture(deployFixture);

      await hub.write.pause({ account: owner.account });
      await hub.write.createPlan(
        [usdc.address, BigInt(PRICE), PERIOD, "ipfs://paused-plan"],
        { account: provider.account }
      );

      expect(await hub.read.planCount()).to.equal(1n);
    });

    it("Should NOT block updatePlan when paused", async function () {
      const { hub, owner, provider } = await loadFixture(fixtureWithPlan);

      await hub.write.pause({ account: owner.account });
      await hub.write.updatePlan([0n, false, "ipfs://updated-while-paused"], {
        account: provider.account,
      });

      const plan = await hub.read.getPlan([0n]);
      expect(plan.active).to.be.false;
    });
  });

  describe("View helpers", function () {
    it("Should return correct subscriber subs", async function () {
      const { hub, subscriber } = await loadFixture(fixtureWithSubscription);

      const subs = await hub.read.getSubscriberSubs([
        subscriber.account.address,
      ]);
      expect(subs.length).to.equal(1);
      expect(subs[0]).to.equal(0n);
    });

    it("Should return correct plan subscriptions", async function () {
      const { hub, subscriber, subscriber2 } =
        await loadFixture(fixtureWithPlan);

      await hub.write.subscribe([0n], { account: subscriber.account });
      await hub.write.subscribe([0n], { account: subscriber2.account });

      const subs = await hub.read.getPlanSubscriptions([0n]);
      expect(subs.length).to.equal(2);
      expect(subs[0]).to.equal(0n);
      expect(subs[1]).to.equal(1n);
    });

    it("Should return correct subscription count", async function () {
      const { hub, subscriber, subscriber2 } =
        await loadFixture(fixtureWithPlan);

      expect(await hub.read.subscriptionCount()).to.equal(0n);

      await hub.write.subscribe([0n], { account: subscriber.account });
      expect(await hub.read.subscriptionCount()).to.equal(1n);

      await hub.write.subscribe([0n], { account: subscriber2.account });
      expect(await hub.read.subscriptionCount()).to.equal(2n);
    });
  });
});
