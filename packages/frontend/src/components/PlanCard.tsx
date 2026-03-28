"use client";

import Link from "next/link";
import { usePlan, usePlanSubscriptions } from "@/hooks/useSubscriptionsHub";
import { formatUSDC, formatPeriod, shortenAddress } from "@/lib/utils";

export function PlanCard({ planId }: { planId: bigint }) {
  const { data: plan } = usePlan(planId);
  const { data: subs } = usePlanSubscriptions(planId);

  if (!plan) return null;

  return (
    <div className="bg-gray-800/50 rounded-xl p-6">
      <div className="flex justify-between items-start mb-4">
        <div>
          <h3 className="font-semibold text-lg">Plan #{planId.toString()}</h3>
          <p className="text-gray-400 text-sm">
            {formatUSDC(plan.price)} USDC / {formatPeriod(plan.period)}
          </p>
        </div>
        <span
          className={`px-2 py-1 rounded text-xs ${
            plan.active
              ? "bg-green-900/20 text-green-400"
              : "bg-red-900/20 text-red-400"
          }`}
        >
          {plan.active ? "Active" : "Inactive"}
        </span>
      </div>

      <div className="text-sm text-gray-500 mb-4">
        <p>Provider: {shortenAddress(plan.provider)}</p>
        {plan.metadataURI && (
          <p className="truncate">Metadata: {plan.metadataURI}</p>
        )}
        <p>Subscribers: {subs ? subs.length : 0}</p>
      </div>

      <Link
        href={`/subscribe/${planId}`}
        className="text-blue-400 text-sm hover:underline"
      >
        View subscribe page
      </Link>
    </div>
  );
}
