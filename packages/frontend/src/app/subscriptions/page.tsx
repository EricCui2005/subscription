"use client";

import { SubscriptionList } from "@/components/SubscriptionList";

export default function SubscriptionsPage() {
  return (
    <main className="min-h-screen bg-gray-900 text-white">
      <div className="container mx-auto px-4 py-12 max-w-2xl">
        <h2 className="text-3xl font-bold mb-8">My Subscriptions</h2>
        <SubscriptionList />
      </div>
    </main>
  );
}
