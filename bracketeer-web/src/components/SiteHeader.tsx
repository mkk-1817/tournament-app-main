import Link from "next/link";

import { signOut } from "@/lib/actions";
import type { User } from "@/lib/types";
import { initials } from "@/lib/ui";

const LINKS = [
  { href: "/dashboard", label: "Today" },
  { href: "/tournaments", label: "Tournaments" },
  { href: "/teams", label: "Teams" },
  { href: "/players", label: "Players" },
];

export function SiteHeader({ user }: { user: User }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
        <Link href="/dashboard" className="flex items-baseline gap-2">
          <span className="font-display text-lg font-extrabold uppercase tracking-[-0.03em]">
            Bracketeer
          </span>
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.2em] text-muted sm:inline">
            any sport
          </span>
        </Link>

        <nav className="flex flex-1 items-center gap-1 overflow-x-auto">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-muted transition hover:bg-paper hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <span
            className="grid h-8 w-8 place-items-center rounded-full font-mono text-xs font-bold text-white"
            style={{ backgroundColor: user.avatar_color ?? "var(--mark)" }}
            title={`${user.name} · ${user.role}`}
          >
            {initials(user.name)}
          </span>
          <form action={signOut}>
            <button type="submit" className="text-sm text-muted transition hover:text-ink">
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
