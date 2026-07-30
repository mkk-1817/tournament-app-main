import Link from "next/link";

import { Empty } from "@/components/Empty";
import { TournamentPill } from "@/components/StatusPill";
import { apiSafe } from "@/lib/api";
import type { Sport, Tournament, TournamentStatus } from "@/lib/types";
import { FORMAT_LABELS, formatDay } from "@/lib/ui";

const FILTERS: { key: string; label: string }[] = [
  { key: "", label: "All" },
  { key: "draft", label: "Drafts" },
  { key: "in_progress", label: "Running" },
  { key: "completed", label: "Finished" },
];

export default async function TournamentsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const [tournaments, sports] = await Promise.all([
    apiSafe<Tournament[]>(`/tournaments?limit=100${status ? `&status=${status}` : ""}`),
    apiSafe<Sport[]>("/sports"),
  ]);
  const sportOf = new Map((sports ?? []).map((sport) => [sport.key, sport]));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Everything you are running</p>
          <h1 className="mt-1 text-3xl font-extrabold uppercase">Tournaments</h1>
        </div>
        <Link href="/tournaments/new" className="btn btn-primary">
          New tournament
        </Link>
      </header>

      <nav className="flex gap-2">
        {FILTERS.map((filter) => (
          <Link
            key={filter.label}
            href={filter.key ? `/tournaments?status=${filter.key}` : "/tournaments"}
            className="rounded-md border px-3 py-1.5 text-sm font-medium transition"
            style={{
              borderColor: (status ?? "") === filter.key ? "var(--ink)" : "var(--line)",
              backgroundColor: (status ?? "") === filter.key ? "var(--ink)" : "var(--surface)",
              color: (status ?? "") === filter.key ? "#fff" : "var(--muted)",
            }}
          >
            {filter.label}
          </Link>
        ))}
      </nav>

      {tournaments && tournaments.length > 0 ? (
        <div className="card overflow-hidden">
          {tournaments.map((tournament) => (
            <Link
              key={tournament.id}
              href={`/tournaments/${tournament.id}`}
              className="flex flex-wrap items-center gap-4 border-b border-line px-4 py-4 transition last:border-0 hover:bg-paper"
            >
              <div className="min-w-56 flex-1">
                <h2 className="font-bold">{tournament.name}</h2>
                <p className="mt-0.5 text-sm text-muted">
                  {sportOf.get(tournament.sport_key)?.icon ?? ""}{" "}
                  {sportOf.get(tournament.sport_key)?.name ?? tournament.sport_key} ·{" "}
                  {FORMAT_LABELS[tournament.format]}
                </p>
              </div>
              <p className="font-mono text-sm tabular-nums text-muted">
                {tournament.participants.length} {tournament.participant_type}s
              </p>
              <p className="hidden text-sm text-muted sm:block">{formatDay(tournament.starts_at)}</p>
              <TournamentPill status={tournament.status as TournamentStatus} />
            </Link>
          ))}
        </div>
      ) : (
        <Empty
          title="No tournaments here"
          hint="Create one, enter your teams or players, and make the draw."
          action={
            <Link href="/tournaments/new" className="btn btn-primary">
              New tournament
            </Link>
          }
        />
      )}
    </div>
  );
}
