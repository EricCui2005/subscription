"use client";

import {
  useReadContract,
  useWriteContract,
  useWaitForTransactionReceipt,
  useChainId,
} from "wagmi";
import {
  SUBSCRIPTIONS_HUB_ABI,
  HUB_ADDRESSES,
  USDC_ADDRESSES,
  type SupportedChainId,
} from "@subscription/contracts";

const ERC20_APPROVE_ABI = [
  {
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    name: "approve",
    outputs: [{ name: "", type: "bool" }],
    stateMutability: "nonpayable",
    type: "function",
  },
  {
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    name: "allowance",
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
    type: "function",
  },
] as const;

export function useHubContract() {
  const chainId = useChainId();
  const address = HUB_ADDRESSES[chainId as SupportedChainId];
  const usdcAddress = USDC_ADDRESSES[chainId as SupportedChainId];

  return {
    address,
    usdcAddress,
    abi: SUBSCRIPTIONS_HUB_ABI,
    isSupported: !!address,
  };
}

export function usePlanCount() {
  const { address, abi, isSupported } = useHubContract();

  return useReadContract({
    address,
    abi,
    functionName: "planCount",
    query: { enabled: isSupported },
  });
}

export function usePlan(planId: bigint | undefined) {
  const { address, abi, isSupported } = useHubContract();

  return useReadContract({
    address,
    abi,
    functionName: "getPlan",
    args: planId !== undefined ? [planId] : undefined,
    query: { enabled: isSupported && planId !== undefined },
  });
}

export function useSubscriberSubs(subscriber: `0x${string}` | undefined) {
  const { address, abi, isSupported } = useHubContract();

  return useReadContract({
    address,
    abi,
    functionName: "getSubscriberSubs",
    args: subscriber ? [subscriber] : undefined,
    query: { enabled: isSupported && !!subscriber },
  });
}

export function useSubscription(subId: bigint | undefined) {
  const { address, abi, isSupported } = useHubContract();

  return useReadContract({
    address,
    abi,
    functionName: "getSubscription",
    args: subId !== undefined ? [subId] : undefined,
    query: { enabled: isSupported && subId !== undefined },
  });
}

export function usePlanSubscriptions(planId: bigint | undefined) {
  const { address, abi, isSupported } = useHubContract();

  return useReadContract({
    address,
    abi,
    functionName: "getPlanSubscriptions",
    args: planId !== undefined ? [planId] : undefined,
    query: { enabled: isSupported && planId !== undefined },
  });
}

export function useFeeBps() {
  const { address, abi, isSupported } = useHubContract();

  return useReadContract({
    address,
    abi,
    functionName: "feeBps",
    query: { enabled: isSupported },
  });
}

export function useCreatePlan() {
  const { address, abi } = useHubContract();
  const { data: hash, writeContract, isPending, error, reset } = useWriteContract();

  const {
    isLoading: isConfirming,
    isSuccess,
    data: receipt,
  } = useWaitForTransactionReceipt({ hash });

  const createPlan = (
    token: `0x${string}`,
    price: bigint,
    period: number,
    metadataURI: string
  ) => {
    writeContract({
      address,
      abi,
      functionName: "createPlan",
      args: [token, price, period, metadataURI],
    });
  };

  return { createPlan, hash, isPending, isConfirming, isSuccess, receipt, error, reset };
}

export function useSubscribe() {
  const { address, abi } = useHubContract();
  const { data: hash, writeContract, isPending, error, reset } = useWriteContract();

  const {
    isLoading: isConfirming,
    isSuccess,
    data: receipt,
  } = useWaitForTransactionReceipt({ hash });

  const subscribe = (planId: bigint) => {
    writeContract({
      address,
      abi,
      functionName: "subscribe",
      args: [planId],
    });
  };

  return { subscribe, hash, isPending, isConfirming, isSuccess, receipt, error, reset };
}

export function useCancelSubscription() {
  const { address, abi } = useHubContract();
  const { data: hash, writeContract, isPending, error, reset } = useWriteContract();

  const {
    isLoading: isConfirming,
    isSuccess,
    data: receipt,
  } = useWaitForTransactionReceipt({ hash });

  const cancel = (subId: bigint) => {
    writeContract({
      address,
      abi,
      functionName: "cancelSubscription",
      args: [subId],
    });
  };

  return { cancel, hash, isPending, isConfirming, isSuccess, receipt, error, reset };
}

export function useApproveUSDC() {
  const { address: hubAddress, usdcAddress } = useHubContract();
  const { data: hash, writeContract, isPending, error, reset } = useWriteContract();

  const {
    isLoading: isConfirming,
    isSuccess,
    data: receipt,
  } = useWaitForTransactionReceipt({ hash });

  const approve = (amount: bigint) => {
    writeContract({
      address: usdcAddress,
      abi: ERC20_APPROVE_ABI,
      functionName: "approve",
      args: [hubAddress, amount],
    });
  };

  return { approve, hash, isPending, isConfirming, isSuccess, receipt, error, reset };
}

export function useUSDCAllowance(owner: `0x${string}` | undefined) {
  const { address: hubAddress, usdcAddress, isSupported } = useHubContract();

  return useReadContract({
    address: usdcAddress,
    abi: ERC20_APPROVE_ABI,
    functionName: "allowance",
    args: owner && hubAddress ? [owner, hubAddress] : undefined,
    query: { enabled: isSupported && !!owner },
  });
}
