"use client";

import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import {
  useSubscribe,
  useApproveUSDC,
  useUSDCAllowance,
} from "@/hooks/useSubscriptionsHub";

interface SubscribeButtonProps {
  planId: bigint;
  price: bigint;
}

export function SubscribeButton({ planId, price }: SubscribeButtonProps) {
  const { address, isConnected } = useAccount();
  const { data: allowance } = useUSDCAllowance(address);
  const {
    approve,
    isPending: isApprovePending,
    isConfirming: isApproveConfirming,
    isSuccess: isApproveSuccess,
  } = useApproveUSDC();
  const {
    subscribe,
    isPending: isSubPending,
    isConfirming: isSubConfirming,
    isSuccess: isSubSuccess,
    error: subError,
    hash,
  } = useSubscribe();

  if (!isConnected) {
    return (
      <div className="text-center">
        <p className="text-gray-400 mb-4">Connect wallet to subscribe</p>
        <ConnectButton />
      </div>
    );
  }

  if (isSubSuccess) {
    return (
      <div className="bg-green-900/20 border border-green-500 rounded-lg p-6 text-center">
        <h3 className="text-green-400 font-semibold text-lg mb-2">
          Subscribed!
        </h3>
        <p className="text-gray-300 mb-2">
          Your subscription is active. You will be charged automatically each
          period.
        </p>
        {hash && (
          <p className="text-gray-500 text-sm break-all">Tx: {hash}</p>
        )}
      </div>
    );
  }

  // Need large allowance for recurring charges
  const needsApproval =
    allowance === undefined || allowance < price * 1000n;

  const hasApproved = isApproveSuccess || !needsApproval;

  return (
    <div className="space-y-4">
      {/* Step 1: Approve */}
      <button
        onClick={() => approve(price * 1000n)} // Approve for ~1000 periods
        disabled={hasApproved || isApprovePending || isApproveConfirming}
        className={`w-full font-semibold py-3 px-6 rounded-lg transition-colors ${
          hasApproved
            ? "bg-green-900/20 text-green-400 cursor-default"
            : "bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white"
        }`}
      >
        {hasApproved
          ? "1. USDC Approved"
          : isApprovePending
          ? "Confirm Approval in Wallet..."
          : isApproveConfirming
          ? "Approving..."
          : "1. Approve USDC"}
      </button>

      {/* Step 2: Subscribe */}
      <button
        onClick={() => subscribe(planId)}
        disabled={
          !hasApproved || isSubPending || isSubConfirming
        }
        className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-semibold py-3 px-6 rounded-lg transition-colors"
      >
        {isSubPending
          ? "Confirm in Wallet..."
          : isSubConfirming
          ? "Subscribing..."
          : "2. Subscribe"}
      </button>

      {subError && (
        <div className="bg-red-900/20 border border-red-500 rounded p-3">
          <p className="text-red-400 text-sm">{subError.message}</p>
        </div>
      )}
    </div>
  );
}
