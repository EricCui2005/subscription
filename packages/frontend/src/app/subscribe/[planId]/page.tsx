"use client";

import { useParams } from "next/navigation";
import { usePlan, useFeeBps } from "@/hooks/useSubscriptionsHub";
import { SubscribeButton } from "@/components/SubscribeButton";
import {
  formatUSDC,
  formatPeriod,
  shortenAddress,
  calculateFee,
} from "@/lib/utils";

export default function SubscribePage() {
  const params = useParams();
  const planId = BigInt(params.planId as string);
  const { data: plan, isLoading } = usePlan(planId);
  const { data: feeBps } = useFeeBps();

  if (isLoading) {
    return (
      <main className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-white">Loading...</div>
      </main>
    );
  }

  if (!plan) {
    return (
      <main className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-6">404</div>
          <h1 className="text-2xl font-bold text-white mb-4">
            Plan Not Found
          </h1>
          <p className="text-gray-400">
            Plan #{planId.toString()} does not exist.
          </p>
        </div>
      </main>
    );
  }

  if (!plan.active) {
    return (
      <main className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-white mb-4">
            Plan Inactive
          </h1>
          <p className="text-gray-400">
            This plan is no longer accepting new subscribers.
          </p>
        </div>
      </main>
    );
  }

  const fee = feeBps ? calculateFee(BigInt(plan.price), feeBps) : 0n;
  const payout = BigInt(plan.price) - fee;

  return (
    <main className="min-h-screen bg-gray-900 text-white">
      <div className="container mx-auto px-4 py-12 max-w-md">
        <section className="bg-gray-800/50 rounded-xl p-8">
          <h2 className="text-2xl font-bold text-center mb-6">
            Subscribe to Plan #{planId.toString()}
          </h2>

          <div className="space-y-4 mb-8">
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">Price</span>
              <span>{formatUSDC(plan.price)} USDC</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">Period</span>
              <span>{formatPeriod(plan.period)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">Provider</span>
              <span className="font-mono">{shortenAddress(plan.provider)}</span>
            </div>
            {feeBps !== undefined && (
              <>
                <div className="border-t border-gray-700 pt-4 flex justify-between text-sm">
                  <span className="text-gray-400">
                    Protocol Fee ({Number(feeBps) / 100}%)
                  </span>
                  <span>-{formatUSDC(fee)} USDC</span>
                </div>
                <div className="flex justify-between text-sm font-semibold">
                  <span>Creator receives</span>
                  <span>{formatUSDC(payout)} USDC</span>
                </div>
              </>
            )}
            {plan.metadataURI && (
              <div className="text-sm text-gray-500 truncate">
                Metadata: {plan.metadataURI}
              </div>
            )}
          </div>

          <SubscribeButton planId={planId} price={BigInt(plan.price)} />
        </section>
      </div>
    </main>
  );
}
