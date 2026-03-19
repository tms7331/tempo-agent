import { Chat } from "@/components/Chat";

export default function SavePage() {
  return (
    <div className="max-w-4xl mx-auto px-6 py-8 h-[calc(100vh-3.5rem)] flex flex-col">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Save</h1>
        <p className="text-sm text-muted mt-1">
          Deposit USDC into your Tempo wallet. Tell the agent about your expenses and it will recommend how much to save.
        </p>
      </div>
      <div className="flex-1 border border-border rounded-xl bg-surface overflow-hidden">
        <Chat
          placeholder="Tell me about your monthly expenses and savings goals..."
          context="save"
        />
      </div>
    </div>
  );
}
