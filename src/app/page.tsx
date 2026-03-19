import Link from "next/link";

function CrystalShape({ variant = "pentagon" }: { variant?: "pentagon" | "diamond" | "hexagon" }) {
  const shapes = {
    pentagon: {
      outer: "polygon(50% 0%, 100% 38%, 82% 100%, 18% 100%, 0% 38%)",
      inner: "polygon(50% 8%, 93% 40%, 78% 93%, 22% 93%, 7% 40%)",
    },
    diamond: {
      outer: "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)",
      inner: "polygon(50% 8%, 92% 50%, 50% 92%, 8% 50%)",
    },
    hexagon: {
      outer: "polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)",
      inner: "polygon(28% 5%, 72% 5%, 95% 50%, 72% 95%, 28% 95%, 5% 50%)",
    },
  };

  const shape = shapes[variant];

  return (
    <div className="relative w-28 h-28">
      {/* Glow layer */}
      <div
        className="absolute inset-0 blur-2xl opacity-30"
        style={{
          background: "radial-gradient(circle, rgba(255,77,0,0.4) 0%, transparent 70%)",
        }}
      />
      {/* Outer shell */}
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(135deg, rgba(255,77,0,0.25), rgba(255,140,0,0.1))",
          clipPath: shape.outer,
          animation: "float 6s ease-in-out infinite",
        }}
      />
      {/* Inner face */}
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(225deg, rgba(255,107,53,0.15), rgba(255,77,0,0.05))",
          clipPath: shape.inner,
          animation: "float 6s ease-in-out infinite 0.3s",
        }}
      />
      {/* Edge highlight */}
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(180deg, rgba(255,140,0,0.3) 0%, transparent 40%)",
          clipPath: shape.outer,
          opacity: 0.5,
          animation: "float 6s ease-in-out infinite 0.1s",
        }}
      />
    </div>
  );
}

function OrbitalRings() {
  return (
    <div className="relative w-32 h-32">
      {/* Center diamond */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          className="w-10 h-10"
          style={{
            background: "linear-gradient(135deg, rgba(255,77,0,0.3), rgba(200,200,200,0.15))",
            clipPath: "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)",
          }}
        />
      </div>
      {/* Ring 1 */}
      <div
        className="absolute inset-2 border border-accent/20 rounded-full"
        style={{ animation: "rotateShape 12s linear infinite", transform: "rotateX(60deg)" }}
      />
      {/* Ring 2 */}
      <div
        className="absolute inset-4 border border-accent-secondary/15 rounded-full"
        style={{ animation: "rotateShape 8s linear infinite reverse", transform: "rotateX(60deg) rotateY(30deg)" }}
      />
      {/* Glow */}
      <div
        className="absolute inset-0 blur-3xl opacity-20"
        style={{ background: "radial-gradient(circle, rgba(255,77,0,0.5) 0%, transparent 60%)" }}
      />
    </div>
  );
}

function DotMatrix() {
  return (
    <div className="relative w-28 h-28 flex items-center justify-center">
      <div className="grid grid-cols-6 gap-1.5">
        {Array.from({ length: 36 }).map((_, i) => {
          const row = Math.floor(i / 6);
          const col = i % 6;
          const dist = Math.sqrt(Math.pow(row - 2.5, 2) + Math.pow(col - 2.5, 2));
          const opacity = Math.max(0, 1 - dist / 3.5);
          return (
            <div
              key={i}
              className="w-2 h-2 rounded-full"
              style={{
                background: `rgba(255, ${60 + col * 15}, 0, ${opacity * 0.7})`,
                boxShadow: opacity > 0.5 ? `0 0 6px rgba(255, 77, 0, ${opacity * 0.4})` : "none",
                animation: `glowPulse ${3 + (i % 4)}s ease-in-out infinite ${(i % 7) * 0.3}s`,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <div className="max-w-5xl mx-auto px-6 py-20 relative">
      {/* Ambient background glow */}
      <div className="glow-orb w-[500px] h-[500px] bg-accent/[0.03] -top-48 -right-48 fixed" />
      <div className="glow-orb w-[400px] h-[400px] bg-accent-secondary/[0.02] -bottom-32 -left-32 fixed" />

      {/* Hero */}
      <div className="space-y-5 animate-fade-up">
        <p className="text-xs font-mono text-accent tracking-[0.3em] uppercase">DeFi Agent on Tempo</p>
        <h1 className="font-display text-6xl md:text-7xl font-800 tracking-tight leading-[0.95]">
          <span className="text-accent">S</span>ave<br />
          <span className="text-accent">S</span>pend<br />
          <span className="text-accent">H</span>edge
        </h1>
        <p className="text-lg text-muted-light max-w-lg leading-relaxed">
          Your personal DeFi savings agent. Tell it about your expenses, your goals,
          and let it help you save smarter — all powered by Tempo.
        </p>
      </div>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-6 gap-4 pt-16">
        {/* Save - Large card spanning 4 cols */}
        <Link href="/save" className="md:col-span-4 group animate-fade-up stagger-2">
          <div className="glow-card p-8 h-full min-h-[260px] flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div className="space-y-3 max-w-sm">
                <h2 className="font-display text-2xl font-bold group-hover:text-accent transition-colors">
                  Save
                </h2>
                <p className="text-sm text-muted leading-relaxed">
                  Deposit into your Tempo wallet. Track savings goals
                  and get AI-powered recommendations on how much to set aside.
                </p>
              </div>
              <CrystalShape variant="pentagon" />
            </div>
            <div className="flex items-center gap-2 text-xs text-muted group-hover:text-accent/70 transition-colors mt-6">
              <span>Explore</span>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="transform group-hover:translate-x-1 transition-transform">
                <path d="M6 3L11 8L6 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
          </div>
        </Link>

        {/* Spend - 2 cols */}
        <Link href="/spend" className="md:col-span-2 group animate-fade-up stagger-3">
          <div className="glow-card p-8 h-full min-h-[260px] flex flex-col justify-between">
            <div className="space-y-3">
              <h2 className="font-display text-2xl font-bold group-hover:text-accent transition-colors">
                Spend
              </h2>
              <p className="text-sm text-muted leading-relaxed">
                Find the best deals on Craigslist and cheap flights.
                The agent searches for you.
              </p>
            </div>
            <div className="flex justify-end mt-4">
              <DotMatrix />
            </div>
          </div>
        </Link>

        {/* How it works - 2 cols */}
        <div className="md:col-span-2 animate-fade-up stagger-4">
          <div className="glow-card p-8 h-full min-h-[220px]">
            <p className="text-xs font-mono text-accent tracking-widest uppercase mb-5">How it works</p>
            <ol className="space-y-3 text-sm text-muted-light">
              <li className="flex gap-3">
                <span className="text-accent font-mono text-xs mt-0.5">01</span>
                <span>Connect your Tempo wallet</span>
              </li>
              <li className="flex gap-3">
                <span className="text-accent font-mono text-xs mt-0.5">02</span>
                <span>Tell the agent about your expenses</span>
              </li>
              <li className="flex gap-3">
                <span className="text-accent font-mono text-xs mt-0.5">03</span>
                <span>Get recommendations across Save, Spend & Hedge</span>
              </li>
            </ol>
          </div>
        </div>

        {/* Hedge - 4 cols */}
        <Link href="/hedge" className="md:col-span-4 group animate-fade-up stagger-5">
          <div className="glow-card p-8 h-full min-h-[220px] flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div className="space-y-3 max-w-sm">
                <h2 className="font-display text-2xl font-bold group-hover:text-accent transition-colors">
                  Hedge
                </h2>
                <p className="text-sm text-muted leading-relaxed">
                  Create peer-to-peer hedging contracts on Tempo to lock in prices
                  for rent, housing, and other expenses.
                </p>
              </div>
              <OrbitalRings />
            </div>
            <div className="flex items-center gap-2 text-xs text-muted group-hover:text-accent/70 transition-colors mt-4">
              <span>Explore</span>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="transform group-hover:translate-x-1 transition-transform">
                <path d="M6 3L11 8L6 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
          </div>
        </Link>
      </div>
    </div>
  );
}
