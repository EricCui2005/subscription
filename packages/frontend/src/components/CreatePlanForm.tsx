"use client";

import { useState } from "react";
import { useAccount } from "wagmi";
import { useCreatePlan, useHubContract, useFeeBps } from "@/hooks/useSubscriptionsHub";
import { parseUSDC, PERIOD_PRESETS } from "@/lib/utils";

export function CreatePlanForm() {
  const { isConnected } = useAccount();
  const { usdcAddress } = useHubContract();
  const { data: feeBps } = useFeeBps();
  const {
    createPlan,
    isPending,
    isConfirming,
    isSuccess,
    error,
    hash,
    reset,
  } = useCreatePlan();

  const [price, setPrice] = useState("");
  const [periodPreset, setPeriodPreset] = useState(String(PERIOD_PRESETS["30 Days"]));
  const [customPeriod, setCustomPeriod] = useState("");
  const [metadataURI, setMetadataURI] = useState("");

  const isCustom = periodPreset === "custom";
  const period = isCustom ? customPeriod : periodPreset;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!price || !period || !usdcAddress) return;

    createPlan(
      usdcAddress,
      parseUSDC(price),
      Number(period),
      metadataURI || ""
    );
  };

  if (!isConnected) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-400">Connect your wallet to create a plan</p>
      </div>
    );
  }

  if (isSuccess) {
    return (
      <div className="bg-green-900/20 border border-green-500 rounded-lg p-6">
        <h3 className="text-green-400 font-semibold text-lg mb-2">
          Plan Created!
        </h3>
        <p className="text-gray-300 mb-4">
          Your subscription plan has been created. Share the plan ID with
          potential subscribers.
        </p>
        {hash && (
          <p className="text-gray-500 text-sm break-all">Tx: {hash}</p>
        )}
        <button
          onClick={() => {
            reset();
            setPrice("");
            setMetadataURI("");
          }}
          className="mt-4 text-gray-400 text-sm hover:text-white transition-colors"
        >
          Create another plan
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-gray-300 mb-2">
          Price (USDC)
        </label>
        <input
          type="number"
          step="0.01"
          min="0"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="10.00"
          className="w-full bg-gray-800 border border-gray-700 rounded px-4 py-2 text-white focus:outline-none focus:border-blue-500"
          required
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-300 mb-2">
          Billing Period
        </label>
        <select
          value={periodPreset}
          onChange={(e) => setPeriodPreset(e.target.value)}
          className="w-full bg-gray-800 border border-gray-700 rounded px-4 py-2 text-white focus:outline-none focus:border-blue-500"
        >
          {Object.entries(PERIOD_PRESETS).map(([label, seconds]) => (
            <option key={seconds} value={seconds}>
              {label}
            </option>
          ))}
          <option value="custom">Custom (seconds)</option>
        </select>
        {isCustom && (
          <input
            type="number"
            min="1"
            step="1"
            value={customPeriod}
            onChange={(e) => setCustomPeriod(e.target.value)}
            placeholder="e.g. 60 for 1 minute"
            className="w-full mt-2 bg-gray-800 border border-gray-700 rounded px-4 py-2 text-white focus:outline-none focus:border-blue-500"
            required
          />
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-300 mb-2">
          Metadata URI (optional)
        </label>
        <input
          type="text"
          value={metadataURI}
          onChange={(e) => setMetadataURI(e.target.value)}
          placeholder="ipfs://... or https://..."
          className="w-full bg-gray-800 border border-gray-700 rounded px-4 py-2 text-white focus:outline-none focus:border-blue-500"
        />
      </div>

      {feeBps !== undefined && (
        <div className="text-sm text-gray-500">
          Protocol fee: {Number(feeBps) / 100}% per charge
        </div>
      )}

      {error && (
        <div className="bg-red-900/20 border border-red-500 rounded p-3">
          <p className="text-red-400 text-sm">{error.message}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={isPending || isConfirming || !price}
        className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-semibold py-3 px-6 rounded-lg transition-colors"
      >
        {isPending
          ? "Confirm in Wallet..."
          : isConfirming
          ? "Creating Plan..."
          : "Create Plan"}
      </button>
    </form>
  );
}
