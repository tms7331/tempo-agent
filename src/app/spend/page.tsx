import { Chat } from "@/components/Chat";

export default function SpendPage() {
  return (
    <div className="max-w-4xl mx-auto px-6 py-8 h-[calc(100vh-3.5rem)] flex flex-col">
      <div className="mb-6 animate-fade-up">
        <h1 className="font-display text-3xl font-bold">Spend</h1>
        <p className="text-sm text-muted mt-1">
          Search for deals on used goods, flights, rentals, sneakers, nearby places, and more. Ask the agent to find what you need.
        </p>
      </div>
      <div className="flex-1 glow-card overflow-hidden animate-fade-up stagger-1">
        <Chat
          placeholder="Search for a used couch in SF, or find flights from SFO to NYC..."
          context="spend"
        />
      </div>
    </div>
  );
}
