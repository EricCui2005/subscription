"use client";

import Link from "next/link";
import { useHubContract, useFeeBps } from "@/hooks/useSubscriptionsHub";
import { useChainId } from "wagmi";

export default function Home() {
  const chainId = useChainId();
  const { isSupported } = useHubContract();
  const { data: feeBps } = useFeeBps();

  return (
    <main className="min-h-screen bg-gray-900 text-white">
      <div className="container mx-auto px-4 py-12 max-w-2xl">
        <section className="text-center mb-12">
          <h2 className="text-4xl font-bold mb-4">
            On-chain Recurring Payments
          </h2>
          <p className="text-gray-400 max-w-xl mx-auto">
            Create subscription plans, accept recurring USDC payments on Base.
            Subscribers approve once, get charged automatically each period.
          </p>
        </section>

        {!isSupported && chainId && (
          <div className="bg-yellow-900/20 border border-yellow-500 rounded-lg p-4 mb-8">
            <p className="text-yellow-400 text-sm">
              SubscriptionsHub is not deployed on this network. Please switch to
              Base or Hardhat local network.
            </p>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <Link
            href="/creator"
            className="bg-gray-800/50 rounded-xl p-8 hover:bg-gray-800 transition-colors"
          >
            <h3 className="text-xl font-semibold mb-2">For Creators</h3>
            <p className="text-gray-400 text-sm">
              Create subscription plans and manage your subscribers.
            </p>
          </Link>
          <Link
            href="/subscriptions"
            className="bg-gray-800/50 rounded-xl p-8 hover:bg-gray-800 transition-colors"
          >
            <h3 className="text-xl font-semibold mb-2">For Subscribers</h3>
            <p className="text-gray-400 text-sm">
              View and manage your active subscriptions.
            </p>
          </Link>
        </div>

        <section className="mt-12 text-center text-sm text-gray-500">
          <p>
            Protocol fee:{" "}
            {feeBps !== undefined ? `${Number(feeBps) / 100}%` : "2%"} | USDC on
            Base
          </p>
        </section>
      </div>
    </main>
  );
}
