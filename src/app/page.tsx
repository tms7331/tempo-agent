import Link from "next/link";

export default function Home() {
  return (
    <div className="max-w-4xl mx-auto px-6 py-24">
      <div className="space-y-6">
        <h1 className="text-5xl font-bold tracking-tight">
          <span className="text-accent">S</span>pend{" "}
          <span className="text-accent">S</span>ave{" "}
          <span className="text-accent">H</span>edge
        </h1>
        <p className="text-xl text-muted max-w-2xl">
          Your personal DeFi savings agent. Tell it about your expenses,
          your goals, and let it help you save smarter, spend less,
          and hedge against price risks — all powered by Tempo.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-8">
          <Link href="/save" className="group">
            <div className="border border-border rounded-xl p-6 hover:border-accent/50 transition-colors bg-surface">
              <h2 className="text-lg font-semibold mb-2 group-hover:text-accent transition-colors">
                Save
              </h2>
              <p className="text-sm text-muted">
                Deposit into your Tempo wallet. Track savings goals and
                get AI-powered recommendations on how much to set aside.
              </p>
            </div>
          </Link>

          <Link href="/spend" className="group">
            <div className="border border-border rounded-xl p-6 hover:border-accent/50 transition-colors bg-surface">
              <h2 className="text-lg font-semibold mb-2 group-hover:text-accent transition-colors">
                Spend
              </h2>
              <p className="text-sm text-muted">
                Find the best deals on Craigslist and cheap flights.
                The agent searches for you and surfaces the best prices.
              </p>
            </div>
          </Link>

          <Link href="/hedge" className="group">
            <div className="border border-border rounded-xl p-6 hover:border-accent/50 transition-colors bg-surface">
              <h2 className="text-lg font-semibold mb-2 group-hover:text-accent transition-colors">
                Hedge
              </h2>
              <p className="text-sm text-muted">
                Create peer-to-peer hedging contracts on Tempo to lock in
                prices for rent, housing, and other expenses.
              </p>
            </div>
          </Link>
        </div>

        <div className="pt-8">
          <h3 className="text-sm font-medium text-muted mb-3">How it works</h3>
          <ol className="text-sm text-muted space-y-2 list-decimal list-inside">
            <li>Connect your Tempo wallet</li>
            <li>Tell the agent about your monthly expenses and financial goals</li>
            <li>Get personalized recommendations across Save, Spend, and Hedge</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
