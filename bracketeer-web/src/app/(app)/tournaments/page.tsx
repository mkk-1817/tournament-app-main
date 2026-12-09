import Link from "next/link";

import { Empty } from "@/components/Empty";
import { TournamentPill } from "@/components/StatusPill";
import { apiSafe } from "@/lib/api";
import { requireUser } from "@/lib/session";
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
  searchParams: Promise<{ status?: string; sport?: string; q?: string }>;
}) {
  const { status, sport, q } = await searchParams;
  const user = await requireUser();
  const canCreate = user.role === "admin" || user.role === "organizer";
  const query = new URLSearchParams({ limit: "100" });
  if (status) query.set("status", status);
  if (sport) query.set("sport", sport);
  if (q) query.set("q", q);

  const [tournaments, sports] = await Promise.all([
    apiSafe<Tournament[]>(`/tournaments?${query.toString()}`),
    apiSafe<Sport[]>("/sports"),
  ]);
  const sportOf = new Map((sports ?? []).map((item) => [item.key, item]));

  const buildFilterHref = (nextStatus: string) => {
    const next = new URLSearchParams();
    if (nextStatus) next.set("status", nextStatus);
    if (sport) next.set("sport", sport);
    if (q) next.set("q", q);
    const qs = next.toString();
    return qs ? `/tournaments?${qs}` : "/tournaments";
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Everything you are running</p>
          <h1 className="mt-1 text-3xl font-extrabold uppercase">Tournaments</h1>
        </div>
        {canCreate ? (
          <Link href="/tournaments/new" className="btn btn-primary">
            New tournament
          </Link>
        ) : null}
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap gap-2">
          {FILTERS.map((filter) => {
            const active = (status ?? "") === filter.key;
            return (
              <Link
                key={filter.label}
                href={buildFilterHref(filter.key)}
                className={`rounded-md border px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? "border-indigo-500 bg-indigo-600 text-white"
                    : "border-line bg-surface text-muted hover:text-ink"
                }`}
              >
                {filter.label}
              </Link>
            );
          })}
        </nav>

        <form className="flex flex-wrap gap-2">
          {status ? <input type="hidden" name="status" value={status} /> : null}
          <select name="sport" defaultValue={sport ?? ""} className="field w-40">
            <option value="">All sports</option>
            {(sports ?? []).map((item) => (
              <option key={item.key} value={item.key}>
                {item.name}
              </option>
            ))}
          </select>
          <input name="q" defaultValue={q ?? ""} className="field w-48" placeholder="Search tournaments" />
          <button type="submit" className="btn btn-ghost">
            Filter
          </button>
        </form>
      </div>

      {tournaments && tournaments.length > 0 ? (
        <div className="card overflow-hidden">
          {tournaments.map((tournament) => (
            <Link
              key={tournament.id}
              href={`/tournaments/${tournament.id}`}
              className="flex flex-wrap items-center gap-4 border-b border-line px-4 py-4 transition last:border-0 hover:bg-slate-800/50"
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
