import { Chat } from "@/components/Chat";

export default function HedgePage() {
  return (
    <div className="max-w-4xl mx-auto px-6 py-8 h-[calc(100vh-3.5rem)] flex flex-col">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Hedge</h1>
        <p className="text-sm text-muted mt-1">
          Create peer-to-peer hedging contracts on Tempo to lock in prices for rent, housing, and other expenses.
        </p>
      </div>
      <div className="flex-1 border border-border rounded-xl bg-surface overflow-hidden">
        <Chat
          placeholder="I want to hedge my rent at $2000/month for 6 months..."
          context="hedge"
        />
      </div>
    </div>
  );
}
