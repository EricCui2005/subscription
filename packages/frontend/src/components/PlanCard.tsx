"use client";

import Link from "next/link";
import { usePlan, usePlanSubscriptions, useSubscription } from "@/hooks/useSubscriptionsHub";
import { formatUSDC, formatPeriod, shortenAddress } from "@/lib/utils";

export function PlanCard({ planId }: { planId: bigint }) {
  const { data: plan } = usePlan(planId);
  const { data: subIds } = usePlanSubscriptions(planId);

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
        <ActiveSubCount subIds={subIds} />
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

function ActiveSubCount({ subIds }: { subIds: readonly bigint[] | undefined }) {
  if (!subIds || subIds.length === 0) return <p>Active subscribers: 0</p>;

  return (
    <p>
      Active subscribers:{" "}
      <ActiveCounter subIds={subIds} index={0} count={0} />
    </p>
  );
}

function ActiveCounter({
  subIds,
  index,
  count,
}: {
  subIds: readonly bigint[];
  index: number;
  count: number;
}) {
  const { data: sub } = useSubscription(subIds[index]);

  const newCount = count + (sub?.active ? 1 : 0);

  if (index + 1 < subIds.length) {
    return <ActiveCounter subIds={subIds} index={index + 1} count={newCount} />;
  }

  return <>{newCount}</>;
}
