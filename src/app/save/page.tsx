"use client";

import { useState, useEffect } from "react";

const AGENT_URL = process.env.NEXT_PUBLIC_AGENT_URL || "http://localhost:3001";

interface WalletData {
  ready: boolean;
  wallet: string;
  balance: {
    total: string;
    locked: string;
    available: string;
    active_sessions: number;
    symbol: string;
  };
  key: {
    address: string;
    chain_id: number;
    network: string;
    spending_limit: {
      unlimited: boolean;
      limit: string;
      remaining: string;
      spent: string;
    };
    expires_at: string;
  };
}

export default function SavePage() {
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function fetchWallet() {
    setLoading(true);
    try {
      const res = await fetch(`${AGENT_URL}/api/wallet`);
      const data = await res.json();
      setWallet(data);
      setError(null);
    } catch {
      setError("Could not connect to agent server");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchWallet();
  }, []);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-8">
        <p className="text-muted animate-pulse">Loading wallet...</p>
      </div>
    );
  }

  if (error || !wallet) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-8">
        <p className="text-red-400">{error || "Wallet not connected"}</p>
      </div>
    );
  }

  const available = parseFloat(wallet.balance.available);
  const locked = parseFloat(wallet.balance.locked);
  const total = parseFloat(wallet.balance.total);
  const limit = parseFloat(wallet.key.spending_limit.limit);
  const spent = parseFloat(wallet.key.spending_limit.spent);
  const remaining = parseFloat(wallet.key.spending_limit.remaining);
  const limitPct = limit > 0 ? (spent / limit) * 100 : 0;
  const expiresAt = new Date(wallet.key.expires_at);

  return (
    <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Save</h1>
          <p className="text-sm text-muted mt-1">
            Your Tempo wallet — deposit USDC and track your savings.
          </p>
        </div>
        <button
          onClick={fetchWallet}
          className="text-xs text-muted border border-border rounded-lg px-3 py-1.5 hover:border-accent/50 transition-colors"
        >
          Refresh
        </button>
      </div>

      {/* Balance Card */}
      <div className="border border-border rounded-xl bg-surface p-6">
        <p className="text-sm text-muted mb-1">Available Balance</p>
        <p className="text-4xl font-bold text-accent">
          ${available.toFixed(2)}{" "}
          <span className="text-lg text-muted font-normal">USDC</span>
        </p>
        <div className="flex gap-6 mt-4 text-sm">
          <div>
            <span className="text-muted">Total: </span>
            <span className="text-foreground">${total.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-muted">Locked: </span>
            <span className="text-foreground">${locked.toFixed(2)}</span>
          </div>
          <div>
            <span className="text-muted">Sessions: </span>
            <span className="text-foreground">
              {wallet.balance.active_sessions}
            </span>
          </div>
        </div>
      </div>

      {/* Spending Limit */}
      <div className="border border-border rounded-xl bg-surface p-6">
        <p className="text-sm text-muted mb-3">Spending Limit</p>
        <div className="flex justify-between text-sm mb-2">
          <span className="text-foreground">
            ${spent.toFixed(2)} spent of ${limit.toFixed(2)}
          </span>
          <span className="text-muted">${remaining.toFixed(2)} remaining</span>
        </div>
        <div className="w-full bg-background rounded-full h-2">
          <div
            className="bg-accent rounded-full h-2 transition-all"
            style={{ width: `${Math.min(limitPct, 100)}%` }}
          />
        </div>
        <p className="text-xs text-muted mt-3">
          Key expires: {expiresAt.toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
          })}
        </p>
      </div>

      {/* Wallet Details */}
      <div className="border border-border rounded-xl bg-surface p-6">
        <p className="text-sm text-muted mb-3">Wallet Details</p>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-muted">Address</span>
            <p className="text-foreground font-mono text-xs mt-1 break-all">
              {wallet.wallet}
            </p>
          </div>
          <div>
            <span className="text-muted">Spending Key</span>
            <p className="text-foreground font-mono text-xs mt-1 break-all">
              {wallet.key.address}
            </p>
          </div>
          <div>
            <span className="text-muted">Network</span>
            <p className="text-foreground mt-1 capitalize">
              {wallet.key.network} (Chain {wallet.key.chain_id})
            </p>
          </div>
          <div>
            <span className="text-muted">Status</span>
            <p className="text-foreground mt-1">
              {wallet.ready ? (
                <span className="text-accent">Connected</span>
              ) : (
                <span className="text-red-400">Disconnected</span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Deposit Button */}
      <div className="border border-border rounded-xl bg-surface p-6 flex items-center justify-between">
        <div>
          <p className="text-sm font-medium">Fund Your Wallet</p>
          <p className="text-xs text-muted mt-1">
            Deposit USDC via the Tempo funding portal (bridge from Base, etc.)
          </p>
        </div>
        <a
          href="https://wallet.tempo.xyz"
          target="_blank"
          rel="noopener noreferrer"
          className="bg-accent text-background px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-accent-dim transition-colors"
        >
          Deposit
        </a>
      </div>
    </div>
  );
}
