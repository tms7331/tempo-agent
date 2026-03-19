"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "SSH" },
  { href: "/save", label: "Save" },
  { href: "/spend", label: "Spend" },
  { href: "/hedge", label: "Hedge" },
];

export function Navbar() {
  const pathname = usePathname();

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
      </div>
    </nav>
  );
}
