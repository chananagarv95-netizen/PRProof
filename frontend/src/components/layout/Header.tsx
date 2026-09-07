"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { CHAIN_NAME, CONTRACT_ADDRESS } from "@/lib/contract";

const NAV = [
  { href: "/review", label: "Review" },
  { href: "/verify", label: "Verify" },
  { href: "/dashboard", label: "Dashboard" },
];

/**
 * A 56px bar: wordmark, three destinations, wallet.
 *
 * The registry chip is the one piece of ambient state worth carrying on every
 * screen, because whether a contract is configured changes what half the
 * product can claim.
 */
export default function Header() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-5 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2 text-[15px] font-semibold text-slate-50 tracking-tight shrink-0"
          >
            <ShieldCheck className="w-[18px] h-[18px] text-sky-400" />
            {/* The wordmark yields to the navigation on a phone: three
                destinations and a wallet button do not fit beside it. */}
            <span className="hidden sm:inline">PRProof</span>
          </Link>

          <nav className="flex items-center gap-0.5 min-w-0 overflow-x-auto">
            {NAV.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "px-1.5 sm:px-2.5 py-1.5 rounded-md text-[13px] whitespace-nowrap transition-colors",
                    active
                      ? "text-slate-50 bg-slate-800/70"
                      : "text-slate-400 hover:text-slate-100 hover:bg-slate-900"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <span
            className="hidden md:inline-flex items-center gap-1.5 text-[11px] text-slate-500 border border-slate-800 rounded-md px-2 py-1"
            title={
              CONTRACT_ADDRESS
                ? `Registry ${CONTRACT_ADDRESS} on ${CHAIN_NAME}`
                : "No registry contract configured"
            }
          >
            <span
              className={cn(
                "w-1.5 h-1.5 rounded-full",
                CONTRACT_ADDRESS ? "bg-emerald-400" : "bg-slate-600"
              )}
            />
            {CONTRACT_ADDRESS ? CHAIN_NAME : "No registry"}
          </span>
          {/* "Connect" rather than "Connect Wallet": at 390px the longer label
              pushes the third navigation item off the bar. */}
          <ConnectButton
            label="Connect"
            showBalance={false}
            accountStatus="address"
            chainStatus="none"
          />
        </div>
      </div>
    </header>
  );
}
