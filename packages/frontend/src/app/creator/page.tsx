"use client";

import { useAccount } from "wagmi";
import { CreatePlanForm } from "@/components/CreatePlanForm";
import { PlanCard } from "@/components/PlanCard";
import { usePlanCount, usePlan } from "@/hooks/useSubscriptionsHub";

function ProviderPlans() {
  const { address } = useAccount();
  const { data: count } = usePlanCount();

  if (!count || count === 0n) {
    return (
      <p className="text-gray-400 text-center py-8">No plans created yet.</p>
    );
  }

  // Show all plans — filter by provider on client
  const planIds = Array.from({ length: Number(count) }, (_, i) => BigInt(i));

  return (
    <div className="space-y-4">
      {planIds.map((planId) => (
        <ProviderPlanFilter key={planId.toString()} planId={planId} provider={address} />
      ))}
    </div>
  );
}

function ProviderPlanFilter({
  planId,
  provider,
}: {
  planId: bigint;
  provider: `0x${string}` | undefined;
}) {
  const { data: plan } = usePlan(planId);

  if (!plan || !provider) return null;
  if (plan.provider.toLowerCase() !== provider.toLowerCase()) return null;

  return <PlanCard planId={planId} />;
}

export default function CreatorPage() {
  const { isConnected } = useAccount();

  return (
    <main className="min-h-screen bg-gray-900 text-white">
      <div className="container mx-auto px-4 py-12 max-w-2xl">
        <h2 className="text-3xl font-bold mb-8">Creator Dashboard</h2>

        <section className="bg-gray-800/50 rounded-xl p-8 mb-8">
          <h3 className="text-xl font-semibold mb-6">Create a Plan</h3>
          <CreatePlanForm />
        </section>

        {isConnected && (
          <section>
            <h3 className="text-xl font-semibold mb-6">Your Plans</h3>
            <ProviderPlans />
          </section>
        )}
      </div>
    </main>
  );
}
