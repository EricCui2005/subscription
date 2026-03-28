"use client";

import Link from "next/link";
import { ConnectButton } from "@rainbow-me/rainbowkit";

export function NavBar() {
  return (
    <header className="border-b border-gray-800">
      <div className="container mx-auto px-4 py-4 max-w-4xl flex justify-between items-center">
        <nav className="flex items-center gap-6">
          <Link href="/" className="text-xl font-bold">
            Subscriptions
          </Link>
          <Link
            href="/creator"
            className="text-gray-400 hover:text-white transition-colors text-sm"
          >
            Creator
          </Link>
          <Link
            href="/subscriptions"
            className="text-gray-400 hover:text-white transition-colors text-sm"
          >
            My Subs
          </Link>
        </nav>
        <ConnectButton />
      </div>
    </header>
  );
}
