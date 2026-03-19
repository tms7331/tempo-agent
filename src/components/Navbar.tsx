"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";

const AGENT_URL = process.env.NEXT_PUBLIC_AGENT_URL || "http://localhost:3001";

const links = [
  { href: "/", label: "SSH" },
  { href: "/save", label: "Save" },
  { href: "/spend", label: "Spend" },
  { href: "/hedge", label: "Hedge" },
];

export function Navbar() {
  const pathname = usePathname();
  const [balance, setBalance] = useState<string | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    fetch(`${AGENT_URL}/api/wallet`)
      .then((r) => r.json())
      .then((data) => {
        if (data.balance) setBalance(data.balance.available);
        if (data.wallet) setAddress(data.wallet);
      })
      .catch(() => {});
  }, []);

  const shortAddress = address
    ? `${address.slice(0, 6)}...${address.slice(-4)}`
    : null;

  return (
    <nav className="border-b border-border bg-surface">
      <div className="max-w-6xl mx-auto px-6 flex items-center h-14 gap-8">
        {links.map(({ href, label }) => {
          const isActive =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          const isHome = href === "/";

          return (
            <Link
              key={href}
              href={href}
              className={`text-sm font-medium transition-colors ${
                isHome
                  ? "text-accent font-bold tracking-tight text-base mr-4"
                  : isActive
                    ? "text-foreground"
                    : "text-muted hover:text-foreground"
              }`}
            >
              {label}
            </Link>
          );
        })}

        <div className="ml-auto flex items-center gap-3">
          {balance !== null && (
            <button
              onClick={() => setHidden(!hidden)}
              className="flex items-center gap-2 text-sm font-mono bg-background border border-border rounded-lg px-3 py-1.5 hover:border-accent/50 transition-colors cursor-pointer"
            >
              <span className="text-accent text-xs">USDC</span>
              <span className="text-foreground">
                {hidden ? "••••••" : `$${parseFloat(balance).toFixed(2)}`}
              </span>
              <span className="text-muted text-xs ml-1">
                {hidden ? "show" : "hide"}
              </span>
            </button>
          )}
          {shortAddress && (
            <span className="text-xs text-muted font-mono">{shortAddress}</span>
          )}
        </div>
      </div>
    </nav>
  );
}
