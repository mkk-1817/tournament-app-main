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
    <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-slate-950/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3.5">
        <Link href="/dashboard" className="group flex items-baseline gap-2.5">
          <span className="font-display text-xl font-black uppercase tracking-tight bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 bg-clip-text text-transparent group-hover:brightness-125 transition">
            Bracketeer
          </span>
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.25em] text-indigo-400/70 sm:inline font-semibold">
            any sport
          </span>
        </Link>

        <nav className="flex flex-1 items-center gap-1.5 overflow-x-auto">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-lg px-3.5 py-1.5 text-sm font-medium text-slate-300 transition-all hover:bg-indigo-500/10 hover:text-white hover:border hover:border-indigo-500/30 border border-transparent"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3.5">
          <span
            className="grid h-9 w-9 place-items-center rounded-full font-mono text-xs font-bold text-white ring-2 ring-indigo-500/50 shadow-md shadow-indigo-500/30 transition hover:scale-105"
            style={{ backgroundColor: user.avatar_color ?? "var(--mark)" }}
            title={`${user.name} · ${user.role}`}
          >
            {initials(user.name)}
          </span>
          <form action={signOut}>
            <button type="submit" className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-400 border border-transparent hover:border-rose-500/20">
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
