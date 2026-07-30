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
        <span className="font-display text-lg font-extrabold uppercase tracking-[-0.03em]">Bracketeer</span>
        <Link href={user ? "/dashboard" : "/login"} className="btn btn-ghost">
          {user ? "Open the app" : "Sign in"}
        </Link>
      </header>

      <section className="mt-20">
        <p className="eyebrow">Foosball · Cricket · Pickleball · Badminton · Chess · Anything else</p>
        <h1 className="mt-3 max-w-3xl text-5xl font-extrabold uppercase leading-[0.95] sm:text-7xl">
          Run the tournament.
          <br />
          <span style={{ color: "var(--mark)" }}>Not the spreadsheet.</span>
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted">
          Enter your teams or players, pick a format, and Bracketeer draws the fixtures, keeps the
          table, and moves winners through the bracket as results come in.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={user ? "/tournaments/new" : "/register"} className="btn btn-primary">
            Start a tournament
          </Link>
          <Link href="/login" className="btn btn-ghost">
            I already have an account
          </Link>
        </div>
      </section>

      {/* the fixture board is the product, so it is the hero image */}
      <section className="card mt-16 overflow-hidden shadow-card">
        <p className="eyebrow border-b border-line px-4 py-2">Live results board</p>
        {SAMPLE.map((match) => (
          <div key={match.round} className="strip" style={{ borderLeftColor: "var(--ink)" }}>
            <div className="hidden w-40 shrink-0 flex-col justify-center py-3 sm:flex">
              <p className="board-head truncate">{match.round}</p>
              <p className="text-[11px] text-muted">Result in</p>
            </div>
            <div className="grid flex-1 grid-cols-[1fr_auto_1fr] items-center gap-3 py-3">
              <p className={`truncate text-right text-sm ${match.h > match.a ? "font-bold" : ""}`}>{match.home}</p>
              <div className="flex flex-col items-center gap-1">
                <div className="flex gap-1">
                  <span className="strip-score" data-win={match.h > match.a}>{match.h}</span>
                  <span className="strip-score" data-win={match.a > match.h}>{match.a}</span>
                </div>
                <p className="font-mono text-[10px] text-muted">{match.unit}</p>
              </div>
              <p className={`truncate text-sm ${match.a > match.h ? "font-bold" : ""}`}>{match.away}</p>
            </div>
          </div>
        ))}
      </section>

      <section className="mt-16">
        <h2 className="text-2xl font-bold uppercase tracking-tight">Six ways to decide a winner</h2>
        <div className="mt-6 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {FORMATS.map((format) => (
            <div key={format} className="bg-surface p-5">
              <h3 className="text-sm font-bold uppercase tracking-[0.08em]">{FORMAT_LABELS[format]}</h3>
              <p className="mt-2 text-sm text-muted">{FORMAT_BLURBS[format]}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-16 grid gap-8 sm:grid-cols-3">
        {[
          ["Any sport", "A sport is a scoring profile: sets or a single number, draws allowed or not, points for a win. Add yours in one JSON block."],
          ["Teams or singles", "The same tournament runs an eight-team cricket cup or a singles badminton draw. Guest entries need no account."],
          ["Tables that hold up", "Points, goal difference, head count, form. Tiebreakers come from the sport, so cricket and chess rank differently."],
        ].map(([title, copy]) => (
          <div key={title}>
            <h3 className="text-sm font-bold uppercase tracking-[0.08em]">{title}</h3>
            <p className="mt-2 text-sm text-muted">{copy}</p>
          </div>
        ))}
      </section>

      <footer className="mt-20 border-t border-line pt-6 text-sm text-muted">
        Bracketeer · run any tournament, for any sport
      </footer>
    </main>
  );
}
