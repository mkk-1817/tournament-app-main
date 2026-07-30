import Link from "next/link";

import { currentUser } from "@/lib/session";
import { FORMAT_BLURBS, FORMAT_LABELS } from "@/lib/ui";
import type { TournamentFormat } from "@/lib/types";

const SAMPLE = [
  { round: "Group B · Round 3", home: "Backend Bashers", away: "Cloud Cutters", h: 184, a: 176, unit: "runs" },
  { round: "Semi-final", home: "Priya Raghavan", away: "Kenji Watanabe", h: 2, a: 1, unit: "21-18  19-21  21-14" },
  { round: "Leg 2 · Round 5", home: "Rod Warriors", away: "Spin Doctors", h: 10, a: 7, unit: "goals" },
];

const FORMATS = Object.keys(FORMAT_LABELS) as TournamentFormat[];

export default async function LandingPage() {
  const user = await currentUser();

  return (
    <main className="mx-auto max-w-5xl px-4 py-16">
      <header className="flex items-center justify-between">
        <span className="font-display text-xl font-black uppercase tracking-tight bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
          Bracketeer
        </span>
        <Link href={user ? "/dashboard" : "/login"} className="btn btn-ghost">
          {user ? "Open the app" : "Sign in"}
        </Link>
      </header>

      <section className="mt-20 relative">
        <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-semibold text-indigo-300 backdrop-blur-md mb-4 shadow-sm">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          Foosball · Cricket · Pickleball · Badminton · Chess · Anything else
        </div>
        <h1 className="mt-3 max-w-3xl text-5xl font-black uppercase leading-[0.95] sm:text-7xl tracking-tight">
          Run the tournament.
          <br />
          <span className="bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
            Not the spreadsheet.
          </span>
        </h1>
        <p className="mt-6 max-w-xl text-lg text-slate-300 leading-relaxed">
          Enter your teams or players, pick a format, and Bracketeer draws the fixtures, keeps the
          table, and moves winners through the bracket as results come in.
        </p>
        <div className="mt-8 flex flex-wrap gap-4">
          <Link href={user ? "/tournaments/new" : "/register"} className="btn btn-primary text-base px-6 py-3">
            Start a tournament
          </Link>
          <Link href="/login" className="btn btn-ghost text-base px-6 py-3">
            I already have an account
          </Link>
        </div>
      </section>

      {/* the fixture board is the product, so it is the hero image */}
      <section className="card mt-16 overflow-hidden border-indigo-500/30 shadow-2xl shadow-indigo-500/10 backdrop-blur-xl">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-3 bg-slate-900/40">
          <p className="eyebrow">Live results board</p>
          <span className="flex items-center gap-1.5 text-[11px] font-mono text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            LIVE SIMULATION
          </span>
        </div>
        {SAMPLE.map((match) => (
          <div key={match.round} className="strip" style={{ borderLeftColor: "var(--mark)" }}>
            <div className="hidden w-44 shrink-0 flex-col justify-center py-3.5 sm:flex">
              <p className="board-head truncate">{match.round}</p>
              <p className="text-[11px] text-slate-400">Result in</p>
            </div>
            <div className="grid flex-1 grid-cols-[1fr_auto_1fr] items-center gap-4 py-3.5">
              <p className={`truncate text-right text-sm ${match.h > match.a ? "font-bold text-white" : "text-slate-300"}`}>{match.home}</p>
              <div className="flex flex-col items-center gap-1">
                <div className="flex gap-1.5">
                  <span className="strip-score" data-win={match.h > match.a}>{match.h}</span>
                  <span className="strip-score" data-win={match.a > match.h}>{match.a}</span>
                </div>
                <p className="font-mono text-[10px] text-slate-400">{match.unit}</p>
              </div>
              <p className={`truncate text-sm ${match.a > match.h ? "font-bold text-white" : "text-slate-300"}`}>{match.away}</p>
            </div>
          </div>
        ))}
      </section>

      <section className="mt-20">
        <h2 className="text-3xl font-extrabold uppercase tracking-tight text-white">Six ways to decide a winner</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FORMATS.map((format) => (
            <div key={format} className="card p-6 border-slate-800/80 bg-slate-900/50 hover:border-indigo-500/40 hover:bg-slate-900/80 transition-all duration-300 group">
              <h3 className="text-sm font-bold uppercase tracking-[0.1em] text-indigo-400 group-hover:text-indigo-300 transition">{FORMAT_LABELS[format]}</h3>
              <p className="mt-2.5 text-sm text-slate-400 leading-relaxed">{FORMAT_BLURBS[format]}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-20 grid gap-6 sm:grid-cols-3">
        {[
          ["Any sport", "A sport is a scoring profile: sets or a single number, draws allowed or not, points for a win. Add yours in one JSON block."],
          ["Teams or singles", "The same tournament runs an eight-team cricket cup or a singles badminton draw. Guest entries need no account."],
          ["Tables that hold up", "Points, goal difference, head count, form. Tiebreakers come from the sport, so cricket and chess rank differently."],
        ].map(([title, copy]) => (
          <div key={title} className="card p-6 bg-slate-900/40 border-slate-800/60">
            <h3 className="text-sm font-bold uppercase tracking-[0.1em] text-white">{title}</h3>
            <p className="mt-2.5 text-sm text-slate-400 leading-relaxed">{copy}</p>
          </div>
        ))}
      </section>

      <footer className="mt-24 border-t border-[var(--line)] pt-8 text-center text-xs font-mono text-slate-500">
        BRACKETEER · RUN ANY TOURNAMENT, FOR ANY SPORT
      </footer>
    </main>
  );
}
