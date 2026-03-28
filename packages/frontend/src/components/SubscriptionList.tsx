"use client";

import { useAccount } from "wagmi";
import {
  useSubscriberSubs,
  useSubscription,
  usePlan,
  useCancelSubscription,
} from "@/hooks/useSubscriptionsHub";
import { formatUSDC, formatPeriod } from "@/lib/utils";

function SubscriptionRow({ subId }: { subId: bigint }) {
  const { data: sub } = useSubscription(subId);
  const { data: plan } = usePlan(sub?.planId);
  const { cancel, isPending, isConfirming, isSuccess } =
    useCancelSubscription();

  if (!sub || !plan) return null;

  const nextCharge = new Date(Number(sub.nextChargeTime) * 1000);

  return (
    <div className="bg-gray-800/50 rounded-xl p-6">
      <div className="flex justify-between items-start mb-3">
        <div>
          <h3 className="font-semibold">
            Plan #{sub.planId.toString()}
          </h3>
          <p className="text-gray-400 text-sm">
            {formatUSDC(plan.price)} USDC / {formatPeriod(plan.period)}
          </p>
        </div>
        <span
          className={`px-2 py-1 rounded text-xs ${
            sub.active
              ? "bg-green-900/20 text-green-400"
              : "bg-red-900/20 text-red-400"
          }`}
        >
          {sub.active ? "Active" : "Cancelled"}
        </span>
      </div>

      {sub.active && (
        <div className="text-sm text-gray-500 mb-4">
          Next charge: {nextCharge.toLocaleDateString()}{" "}
          {nextCharge.toLocaleTimeString()}
        </div>
      )}

      {sub.active && !isSuccess && (
        <button
          onClick={() => cancel(subId)}
          disabled={isPending || isConfirming}
          className="text-red-400 text-sm hover:text-red-300 transition-colors"
        >
          {isPending
            ? "Confirm in Wallet..."
            : isConfirming
            ? "Cancelling..."
            : "Cancel Subscription"}
        </button>
      )}

      {isSuccess && (
        <p className="text-red-400 text-sm">Cancelled.</p>
      )}
    </div>
  );
}

export function SubscriptionList() {
  const { address, isConnected } = useAccount();
  const { data: subIds, isLoading } = useSubscriberSubs(address);

  if (!isConnected) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-400">
          Connect your wallet to view your subscriptions
        </p>
      </div>
    );
  }

  if (isLoading) {
    return <div className="text-gray-400">Loading...</div>;
  }

  if (!subIds || subIds.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-400">No subscriptions yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {subIds.map((subId) => (
        <SubscriptionRow key={subId.toString()} subId={subId} />
      ))}
    </div>
  );
}
