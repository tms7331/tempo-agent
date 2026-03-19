"use client";

import { useState, useEffect } from "react";

const AGENT_URL = process.env.NEXT_PUBLIC_AGENT_URL || "http://localhost:3001";

interface Offer {
  id: number;
  creator: string;
  counterparty: string;
  description: string;
  lockedPrice: number;
  deposit: number;
  expiry: number;
  accepted: boolean;
  settled: boolean;
  raw?: string;
}

export default function HedgePage() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [txResult, setTxResult] = useState<{ txHash: string; blockNumber: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [description, setDescription] = useState("SF 1BR rent");
  const [lockedPrice, setLockedPrice] = useState("2000");
  const [deposit, setDeposit] = useState("10");
  const [duration, setDuration] = useState("2592000"); // 30 days

  async function fetchOffers() {
    setLoading(true);
    try {
      const res = await fetch(`${AGENT_URL}/api/hedge/offers`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setOffers(data.offers || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load offers");
    } finally {
      setLoading(false);
    }
  }

  async function createOffer(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setTxResult(null);
    setError(null);

    try {
      const res = await fetch(`${AGENT_URL}/api/hedge/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description,
          lockedPrice: parseFloat(lockedPrice),
          deposit: parseFloat(deposit),
          duration: parseInt(duration),
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setTxResult(data);
      fetchOffers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Transaction failed");
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    fetchOffers();
  }, []);

  const ZERO_ADDR = "0x0000000000000000000000000000000000000000";

  return (
    <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Hedge</h1>
          <p className="text-sm text-muted mt-1">
            Lock in prices for rent, housing, and other expenses with peer-to-peer contracts.
          </p>
        </div>
        <button
          onClick={fetchOffers}
          className="text-xs text-muted border border-border rounded-lg px-3 py-1.5 hover:border-accent/50 transition-colors"
        >
          Refresh
        </button>
      </div>

      {/* Create Offer Form */}
      <form onSubmit={createOffer} className="border border-border rounded-xl bg-surface p-6 space-y-4">
        <p className="text-sm font-medium mb-2">Create Hedge Offer</p>

        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="text-xs text-muted block mb-1">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent/50"
              placeholder="SF 1BR rent"
            />
          </div>
          <div>
            <label className="text-xs text-muted block mb-1">Locked Price ($)</label>
            <input
              type="number"
              value={lockedPrice}
              onChange={(e) => setLockedPrice(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent/50"
              placeholder="2000"
              step="0.01"
            />
          </div>
          <div>
            <label className="text-xs text-muted block mb-1">Deposit (USDC)</label>
            <input
              type="number"
              value={deposit}
              onChange={(e) => setDeposit(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent/50"
              placeholder="200"
              step="0.01"
            />
          </div>
          <div>
            <label className="text-xs text-muted block mb-1">Duration</label>
            <select
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-accent/50"
            >
              <option value="604800">7 days</option>
              <option value="2592000">30 days</option>
              <option value="7776000">90 days</option>
              <option value="15552000">180 days</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-accent text-background px-5 py-2 rounded-lg text-sm font-medium hover:bg-accent-dim transition-colors disabled:opacity-50"
            >
              {submitting ? "Sending..." : "Create Offer"}
            </button>
          </div>
        </div>
      </form>

      {/* Transaction Result */}
      {txResult && (
        <div className="border border-accent/30 rounded-xl bg-accent/5 p-4">
          <p className="text-sm font-medium text-accent mb-1">Transaction Confirmed</p>
          <p className="text-xs text-muted font-mono break-all">
            tx: {txResult.txHash}
          </p>
          <p className="text-xs text-muted mt-1">Block #{txResult.blockNumber}</p>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="border border-red-500/30 rounded-xl bg-red-500/5 p-4">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      {/* Existing Offers */}
      <div className="border border-border rounded-xl bg-surface p-6">
        <p className="text-sm font-medium mb-4">
          Open Offers {!loading && <span className="text-muted">({offers.length})</span>}
        </p>

        {loading ? (
          <p className="text-sm text-muted animate-pulse">Loading offers...</p>
        ) : offers.length === 0 ? (
          <p className="text-sm text-muted">No offers yet. Create one above.</p>
        ) : (
          <div className="space-y-3">
            {offers.map((offer) => (
              <div
                key={offer.id}
                className="border border-border rounded-lg p-4 hover:border-border/80 transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-medium">
                      #{offer.id} — {offer.description || "Untitled"}
                    </p>
                    <p className="text-xs text-muted mt-1">
                      Locked at ${offer.lockedPrice?.toFixed(2)} | Deposit: ${offer.deposit?.toFixed(2)} USDC
                    </p>
                  </div>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      offer.settled
                        ? "bg-muted/20 text-muted"
                        : offer.accepted
                          ? "bg-accent/20 text-accent"
                          : "bg-yellow-500/20 text-yellow-400"
                    }`}
                  >
                    {offer.settled ? "Settled" : offer.accepted ? "Active" : "Open"}
                  </span>
                </div>
                <div className="flex gap-4 mt-2 text-xs text-muted">
                  <span>Creator: {offer.creator?.slice(0, 6)}...{offer.creator?.slice(-4)}</span>
                  {offer.counterparty && offer.counterparty !== ZERO_ADDR && (
                    <span>Counterparty: {offer.counterparty.slice(0, 6)}...{offer.counterparty.slice(-4)}</span>
                  )}
                  <span>
                    Expires: {new Date(offer.expiry * 1000).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
