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
        <div className="h-8 w-48 bg-surface-elevated rounded-lg animate-pulse" />
        <div className="mt-6 space-y-4">
          <div className="h-40 bg-surface-elevated rounded-2xl animate-pulse" />
          <div className="h-28 bg-surface-elevated rounded-2xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !wallet) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-8">
        <div className="glow-card p-6 border-red-500/20">
          <p className="text-red-400 text-sm">{error || "Wallet not connected"}</p>
        </div>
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
    <div className="max-w-4xl mx-auto px-6 py-8 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between animate-fade-up">
        <div>
          <h1 className="font-display text-3xl font-bold">Save</h1>
          <p className="text-sm text-muted mt-1">
            Your Tempo wallet — deposit USDC and track your savings.
          </p>
        </div>
        <button
          onClick={fetchWallet}
          className="text-xs text-muted border border-border rounded-lg px-3 py-1.5 hover:border-accent/30 hover:text-accent transition-all"
        >
          Refresh
        </button>
      </div>

      {/* Balance Card */}
      <div className="glow-card p-8 animate-fade-up stagger-1 relative overflow-hidden">
        {/* Ambient glow inside card */}
        <div className="absolute -top-20 -right-20 w-60 h-60 bg-accent/[0.04] rounded-full blur-3xl pointer-events-none" />
        <p className="text-xs font-mono text-muted tracking-widest uppercase mb-2">Available Balance</p>
        <p className="font-display text-5xl font-bold text-accent">
          ${available.toFixed(2)}
          <span className="text-lg text-muted font-body font-normal ml-2">USDC</span>
        </p>
        <div className="flex gap-8 mt-6 text-sm">
          <div>
            <span className="text-muted text-xs uppercase tracking-wider">Total</span>
            <p className="text-foreground font-mono mt-0.5">${total.toFixed(2)}</p>
          </div>
          <div>
            <span className="text-muted text-xs uppercase tracking-wider">Locked</span>
            <p className="text-foreground font-mono mt-0.5">${locked.toFixed(2)}</p>
          </div>
          <div>
            <span className="text-muted text-xs uppercase tracking-wider">Sessions</span>
            <p className="text-foreground font-mono mt-0.5">{wallet.balance.active_sessions}</p>
          </div>
        </div>
      </div>

      {/* Spending Limit */}
      <div className="glow-card p-6 animate-fade-up stagger-2">
        <p className="text-xs font-mono text-muted tracking-widest uppercase mb-4">Spending Limit</p>
        <div className="flex justify-between text-sm mb-3">
          <span className="text-foreground font-mono">
            ${spent.toFixed(2)} <span className="text-muted">of</span> ${limit.toFixed(2)}
          </span>
          <span className="text-muted">${remaining.toFixed(2)} remaining</span>
        </div>
        <div className="w-full bg-background rounded-full h-1.5 overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${Math.min(limitPct, 100)}%`,
              background: "linear-gradient(90deg, var(--accent), var(--accent-secondary))",
              boxShadow: "0 0 12px rgba(255, 77, 0, 0.4)",
            }}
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
      <div className="glow-card p-6 animate-fade-up stagger-3">
        <p className="text-xs font-mono text-muted tracking-widest uppercase mb-4">Wallet Details</p>
        <div className="grid grid-cols-2 gap-5 text-sm">
          <div>
            <span className="text-muted text-xs">Address</span>
            <p className="text-foreground font-mono text-xs mt-1 break-all bg-background rounded-lg px-3 py-2 border border-border-subtle">
              {wallet.wallet}
            </p>
          </div>
          <div>
            <span className="text-muted text-xs">Spending Key</span>
            <p className="text-foreground font-mono text-xs mt-1 break-all bg-background rounded-lg px-3 py-2 border border-border-subtle">
              {wallet.key.address}
            </p>
          </div>
          <div>
            <span className="text-muted text-xs">Network</span>
            <p className="text-foreground mt-1 capitalize">
              {wallet.key.network} <span className="text-muted">(Chain {wallet.key.chain_id})</span>
            </p>
          </div>
          <div>
            <span className="text-muted text-xs">Status</span>
            <p className="mt-1">
              {wallet.ready ? (
                <span className="inline-flex items-center gap-1.5 text-accent text-sm">
                  <span className="w-1.5 h-1.5 bg-accent rounded-full shadow-[0_0_6px_rgba(255,77,0,0.6)]" />
                  Connected
                </span>
              ) : (
                <span className="text-red-400">Disconnected</span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Deposit */}
      <div className="glow-card p-6 flex items-center justify-between animate-fade-up stagger-4">
        <div>
          <p className="text-sm font-display font-semibold">Fund Your Wallet</p>
          <p className="text-xs text-muted mt-1">
            Deposit USDC via the Tempo funding portal (bridge from Base, etc.)
          </p>
        </div>
        <a
          href="https://wallet.tempo.xyz"
          target="_blank"
          rel="noopener noreferrer"
          className="px-5 py-2.5 rounded-lg text-sm font-semibold transition-all text-background bg-accent hover:bg-accent-dim"
        >
          Deposit
        </a>
      </div>
    </div>
  );
}
