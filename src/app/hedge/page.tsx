"use client";

import { useState, useEffect } from "react";

const AGENT_URL = process.env.NEXT_PUBLIC_AGENT_URL || "http://localhost:3001";

interface Offer {
  id: number;
  creator: string;
  counterparty: string;
  url: string;
  description: string;
  lockedPrice: number;
  deposit: number;
  counterpartyDeposit: number;
  maxRateBps: number;
  currentRateBps: number;
  matchedAt: number;
  expiry: number;
  settlementPrice: number;
  matched: boolean;
  settled: boolean;
  raw?: string;
}

export default function HedgePage() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [txResult, setTxResult] = useState<{ txHash: string; blockNumber: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Claim state
  const [claimingOfferId, setClaimingOfferId] = useState<number | null>(null);
  const [teeResponse, setTeeResponse] = useState<Record<number, any>>({});
  const [claimRate, setClaimRate] = useState<Record<number, string>>({});
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [generatingPrice, setGeneratingPrice] = useState(false);

  const [url, setUrl] = useState("https://api.example.com/price");
  const [description, setDescription] = useState("SF 1BR rent");
  const [lockedPrice, setLockedPrice] = useState("2000");
  const [deposit, setDeposit] = useState("10");
  const [maxRateBps, setMaxRateBps] = useState("500");
  const [duration, setDuration] = useState("2592000");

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
          url,
          description,
          lockedPrice: parseFloat(lockedPrice),
          deposit: parseFloat(deposit),
          maxRateBps: parseInt(maxRateBps),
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

  async function generatePrice(offerId: number, offerUrl: string) {
    setGeneratingPrice(true);
    setError(null);
    try {
      const res = await fetch(`${AGENT_URL}/api/hedge/generate-price`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: offerUrl }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setTeeResponse((prev) => ({ ...prev, [offerId]: data }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate price");
    } finally {
      setGeneratingPrice(false);
    }
  }

  async function claimOffer(offerId: number) {
    const tee = teeResponse[offerId];
    if (!tee) return;
    setClaimSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${AGENT_URL}/api/hedge/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          offerId,
          rateBps: parseInt(claimRate[offerId] || "0"),
          price: offers.find((o) => o.id === offerId)?.lockedPrice
            ? Math.round(offers.find((o) => o.id === offerId)!.lockedPrice * 100)
            : 200000,
          teeAttestation: "0xdeadbeef",
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setTxResult(data);
      setClaimingOfferId(null);
      setTeeResponse((prev) => {
        const next = { ...prev };
        delete next[offerId];
        return next;
      });
      fetchOffers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Claim failed");
    } finally {
      setClaimSubmitting(false);
    }
  }

  useEffect(() => {
    fetchOffers();
  }, []);

  const ZERO_ADDR = "0x0000000000000000000000000000000000000000";

  return (
    <div className="max-w-4xl mx-auto px-6 py-8 space-y-5">
      <div className="flex items-center justify-between animate-fade-up">
        <div>
          <h1 className="font-display text-3xl font-bold">Hedge</h1>
          <p className="text-sm text-muted mt-1">
            Lock in prices for rent, housing, and other expenses with peer-to-peer contracts.
          </p>
        </div>
        <button
          onClick={fetchOffers}
          className="text-xs text-muted border border-border rounded-lg px-3 py-1.5 hover:border-accent/30 hover:text-accent transition-all"
        >
          Refresh
        </button>
      </div>

      {/* Create Offer Form */}
      <form onSubmit={createOffer} className="glow-card p-6 space-y-4 animate-fade-up stagger-1">
        <p className="text-xs font-mono text-accent tracking-widest uppercase mb-1">Create Hedge Offer</p>

        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="text-xs text-muted block mb-1.5">Price API URL</label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-accent/40 transition-colors font-mono"
              placeholder="https://api.example.com/price"
            />
          </div>
          <div className="col-span-2">
            <label className="text-xs text-muted block mb-1.5">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-accent/40 transition-colors"
              placeholder="SF 1BR rent"
            />
          </div>
          <div>
            <label className="text-xs text-muted block mb-1.5">Locked Price ($)</label>
            <input
              type="number"
              value={lockedPrice}
              onChange={(e) => setLockedPrice(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-accent/40 transition-colors font-mono"
              placeholder="2000"
              step="0.01"
            />
          </div>
          <div>
            <label className="text-xs text-muted block mb-1.5">Deposit (USDC)</label>
            <input
              type="number"
              value={deposit}
              onChange={(e) => setDeposit(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-accent/40 transition-colors font-mono"
              placeholder="200"
              step="0.01"
            />
          </div>
          <div>
            <label className="text-xs text-muted block mb-1.5">Max Rate (bps)</label>
            <input
              type="number"
              value={maxRateBps}
              onChange={(e) => setMaxRateBps(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-accent/40 transition-colors font-mono"
              placeholder="500"
            />
            <p className="text-xs text-muted mt-1">500 = 5% annualized</p>
          </div>
          <div>
            <label className="text-xs text-muted block mb-1.5">Duration</label>
            <select
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-accent/40 transition-colors"
            >
              <option value="604800">7 days</option>
              <option value="2592000">30 days</option>
              <option value="7776000">90 days</option>
              <option value="15552000">180 days</option>
            </select>
          </div>
          <div className="col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full px-5 py-2.5 rounded-lg text-sm font-semibold disabled:opacity-50 transition-all text-background bg-accent hover:bg-accent-dim"
            >
              {submitting ? "Sending..." : "Create Offer"}
            </button>
          </div>
        </div>
      </form>

      {/* Transaction Result */}
      {txResult && (
        <div className="glow-card p-4 border-accent/20 animate-fade-up" style={{ background: "rgba(255,77,0,0.03)" }}>
          <p className="text-sm font-display font-semibold text-accent mb-1">Transaction Confirmed</p>
          <p className="text-xs text-muted font-mono break-all">
            tx: {txResult.txHash}
          </p>
          <p className="text-xs text-muted mt-1">Block #{txResult.blockNumber}</p>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="glow-card p-4 border-red-500/20 animate-fade-up" style={{ background: "rgba(239,68,68,0.03)" }}>
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      {/* Existing Offers */}
      <div className="glow-card p-6 animate-fade-up stagger-2">
        <p className="text-xs font-mono text-muted tracking-widest uppercase mb-5">
          Open Offers {!loading && <span className="text-muted-light">({offers.length})</span>}
        </p>

        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-20 bg-background rounded-xl animate-pulse" />
            ))}
          </div>
        ) : offers.length === 0 ? (
          <p className="text-sm text-muted">No offers yet. Create one above.</p>
        ) : (
          <div className="space-y-3">
            {offers.map((offer) => (
              <div
                key={offer.id}
                className="border border-border rounded-xl p-4 hover:border-border/80 transition-all bg-background/50"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-display font-semibold">
                      #{offer.id} — {offer.description || "Untitled"}
                    </p>
                    <p className="text-xs text-muted mt-1 font-mono">
                      Locked at ${offer.lockedPrice?.toFixed(2)} | Deposit: ${offer.deposit?.toFixed(2)} USDC | Max rate: {offer.maxRateBps}bps
                    </p>
                    {offer.url && (
                      <p className="text-xs text-muted mt-0.5 font-mono truncate max-w-md">
                        {offer.url}
                      </p>
                    )}
                  </div>
                  <span
                    className={`text-xs px-2.5 py-1 rounded-full font-medium whitespace-nowrap ${
                      offer.settled
                        ? "bg-muted/10 text-muted"
                        : offer.matched
                          ? "bg-accent/10 text-accent border border-accent/20"
                          : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                    }`}
                  >
                    {offer.settled ? "Settled" : offer.matched ? `Matched @ ${offer.currentRateBps}bps` : "Open"}
                  </span>
                </div>
                <div className="flex gap-4 mt-3 text-xs text-muted">
                  <span className="font-mono">Creator: {offer.creator?.slice(0, 6)}...{offer.creator?.slice(-4)}</span>
                  {offer.counterparty && offer.counterparty !== ZERO_ADDR && (
                    <span className="font-mono">Cpty: {offer.counterparty.slice(0, 6)}...{offer.counterparty.slice(-4)}</span>
                  )}
                  <span>
                    Expires: {new Date(offer.expiry * 1000).toLocaleDateString()}
                  </span>
                </div>

                {/* Claim section for non-settled offers */}
                {!offer.settled && (
                  <div className="mt-3 pt-3 border-t border-border">
                    {claimingOfferId === offer.id ? (
                      <div className="space-y-3">
                        {/* Generate Price */}
                        {!teeResponse[offer.id] ? (
                          <button
                            onClick={() => generatePrice(offer.id, offer.url)}
                            disabled={generatingPrice}
                            className="px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-50 transition-all bg-accent/10 text-accent border border-accent/20 hover:bg-accent/20"
                          >
                            {generatingPrice ? "Generating..." : "Generate Price"}
                          </button>
                        ) : (
                          <>
                            {/* TEE Response */}
                            <div className="bg-background rounded-lg p-3 border border-border">
                              <p className="text-xs font-mono text-accent mb-1">TEE Price Response</p>
                              <pre className="text-xs text-muted font-mono whitespace-pre-wrap break-all max-h-32 overflow-y-auto">
                                {JSON.stringify(teeResponse[offer.id], null, 2)}
                              </pre>
                            </div>

                            {/* Rate input + Claim button */}
                            <div className="flex items-end gap-3">
                              <div className="flex-1">
                                <label className="text-xs text-muted block mb-1">Rate (bps)</label>
                                <input
                                  type="number"
                                  value={claimRate[offer.id] ?? String(offer.maxRateBps)}
                                  onChange={(e) => setClaimRate((prev) => ({ ...prev, [offer.id]: e.target.value }))}
                                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-accent/40 transition-colors"
                                />
                              </div>
                              <button
                                onClick={() => claimOffer(offer.id)}
                                disabled={claimSubmitting}
                                className="px-5 py-2 rounded-lg text-sm font-semibold disabled:opacity-50 transition-all text-background bg-accent hover:bg-accent-dim"
                              >
                                {claimSubmitting ? "Claiming..." : "Claim Offer"}
                              </button>
                            </div>
                          </>
                        )}
                        <button
                          onClick={() => setClaimingOfferId(null)}
                          className="text-xs text-muted hover:text-foreground transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => {
                          setClaimingOfferId(offer.id);
                          setClaimRate((prev) => ({ ...prev, [offer.id]: String(offer.maxRateBps) }));
                        }}
                        className="text-xs text-accent hover:text-accent-dim transition-colors font-medium"
                      >
                        Claim this offer
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
