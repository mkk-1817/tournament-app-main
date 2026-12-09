import Link from "next/link";

import { Empty } from "@/components/Empty";
import { ScoreStrip } from "@/components/ScoreStrip";
import { TournamentPill } from "@/components/StatusPill";
import { apiSafe } from "@/lib/api";
import { requireUser } from "@/lib/session";
import type { Match, Sport, Team, Tournament, User } from "@/lib/types";
import { FORMAT_LABELS, formatDay } from "@/lib/ui";

export default async function DashboardPage() {
  const user = await requireUser();
  const [tournaments, teams, players, sports, upcoming] = await Promise.all([
    apiSafe<Tournament[]>("/tournaments?limit=50"),
    apiSafe<Team[]>("/teams?limit=200"),
    apiSafe<User[]>("/users?limit=200"),
    apiSafe<Sport[]>("/sports"),
    apiSafe<Match[]>("/matches?status=scheduled&limit=8"),
  ]);

  const running = (tournaments ?? []).filter((item) => item.status === "in_progress");
  const nameOf = new Map((tournaments ?? []).map((item) => [item.id, item.name]));
  const sportOf = new Map((sports ?? []).map((item) => [item.key, item]));

  const stats = [
    { label: "Running now", value: running.length },
    { label: "Matches to play", value: (upcoming ?? []).length },
    { label: "Teams", value: (teams ?? []).length },
    { label: "Players", value: (players ?? []).length },
  ];

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{formatDay(new Date().toISOString())}</p>
          <h1 className="mt-1 text-3xl font-extrabold uppercase">Hello, {user.name.split(" ")[0]}</h1>
        </div>
        {user.role === "admin" || user.role === "organizer" ? (
          <Link href="/tournaments/new" className="btn btn-primary">
            New tournament
          </Link>
        ) : null}
      </header>

      <section className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-surface p-4">
            <p className="font-mono text-3xl font-bold tabular-nums">{stat.value}</p>
            <p className="board-head mt-1">{stat.label}</p>
          </div>
        ))}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold uppercase tracking-tight">Next up</h2>
        {upcoming && upcoming.length > 0 ? (
          <div className="card overflow-hidden">
            {upcoming.map((match) => (
              <div key={match.id}>
                <p className="eyebrow border-b border-line px-4 pt-2">
                  {nameOf.get(match.tournament_id) ?? "Tournament"}
                </p>
                <ScoreStrip match={match} />
              </div>
            ))}
          </div>
        ) : (
          <Empty
            title="No fixtures waiting"
            hint="Once a tournament has a draw, every match still to be played shows up here."
            action={
              <Link href="/tournaments/new" className="btn btn-primary">
                Start a tournament
              </Link>
            }
          />
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold uppercase tracking-tight">Tournaments</h2>
        {tournaments && tournaments.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {tournaments.slice(0, 6).map((tournament) => (
              <Link
                key={tournament.id}
                href={`/tournaments/${tournament.id}`}
                className="card p-4 transition hover:shadow-card"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-bold">{tournament.name}</h3>
                  <TournamentPill status={tournament.status} />
                </div>
                <p className="mt-2 text-sm text-muted">
                  {sportOf.get(tournament.sport_key)?.name ?? tournament.sport_key} ·{" "}
                  {FORMAT_LABELS[tournament.format]} · {tournament.participants.length} entered
                </p>
              </Link>
            ))}
          </div>
        ) : (
          <Empty title="Nothing here yet" hint="Your tournaments will be listed here once you create one." />
        )}
      </section>
    </div>
  );
}
