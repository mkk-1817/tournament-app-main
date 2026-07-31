import Link from "next/link";
import { notFound } from "next/navigation";

import { BracketBoard } from "@/components/BracketBoard";
import { Empty } from "@/components/Empty";
import { ScoreDialog } from "@/components/ScoreDialog";
import { ScoreStrip } from "@/components/ScoreStrip";
import { StandingsTable } from "@/components/StandingsTable";
import { TournamentPill } from "@/components/StatusPill";
import { apiSafe } from "@/lib/api";
import {
  deleteTournament,
  generateFixtures,
  pairNextRound,
  promoteQualifiers,
  resetFixtures,
} from "@/lib/actions";
import type { Match, Sport, StandingRow, Tournament } from "@/lib/types";
import { FORMAT_LABELS, formatDay, isPlayable } from "@/lib/ui";

const VIEWS = [
  { key: "fixtures", label: "Fixtures" },
  { key: "table", label: "Table" },
  { key: "bracket", label: "Bracket" },
  { key: "lineup", label: "Line-up" },
];

const KNOCKOUT_STAGES = ["main", "losers", "grand_final", "third_place"];

export default async function TournamentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string; notice?: string }>;
}) {
  const { id } = await params;
  const { view = "fixtures", notice } = await searchParams;

  const tournament = await apiSafe<Tournament>(`/tournaments/${id}`);
  if (!tournament) notFound();

  const [matches, standings, sports] = await Promise.all([
    apiSafe<Match[]>(`/tournaments/${tournament.id}/matches`),
    apiSafe<StandingRow[]>(`/tournaments/${tournament.id}/standings`),
    apiSafe<Sport[]>("/sports"),
  ]);

  const sport = (sports ?? []).find((item) => item.key === tournament.sport_key);
  const fixtures = matches ?? [];
  const played = fixtures.filter((match) =>
    ["completed", "walkover", "bye"].includes(match.status),
  ).length;
  const isDraft = tournament.status === "draft" || fixtures.length === 0;
  const hasBracket = fixtures.some((match) => KNOCKOUT_STAGES.includes(match.stage));
  const hasTable = fixtures.some((match) => ["group", "league"].includes(match.stage));

  const scoreAction = (match: Match) =>
    sport && isPlayable(match) ? (
      <ScoreDialog
        match={match}
        tournamentId={tournament.id}
        profile={sport.scoring}
        bestOf={tournament.config.best_of}
      />
    ) : null;

  const rounds = Array.from(new Set(fixtures.map((match) => match.round))).sort((a, b) => a - b);

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow">
              {sport?.icon ? `${sport.icon} ` : ""}
              {sport?.name ?? tournament.sport_key} · {FORMAT_LABELS[tournament.format]}
            </p>
            <h1 className="mt-1 text-3xl font-extrabold uppercase">{tournament.name}</h1>
            <p className="mt-1 text-sm text-muted">
              {formatDay(tournament.starts_at)}
              {tournament.venue ? ` · ${tournament.venue}` : ""} ·{" "}
              {tournament.participants.length} {tournament.participant_type}s entered
              {tournament.config?.team_size ? ` (${tournament.config.team_size} per side)` : ""}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <TournamentPill status={tournament.status} />
            <p className="font-mono text-sm tabular-nums text-muted">
              {played} / {fixtures.length} played
            </p>
          </div>
        </div>

        {tournament.description ? (
          <p className="max-w-prose text-sm text-muted">{tournament.description}</p>
        ) : null}

        {notice ? (
          <p className="card px-4 py-2 text-sm" style={{ borderColor: "var(--mark)" }}>
            {notice}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {isDraft ? (
            <form action={generateFixtures.bind(null, tournament.id)}>
              <button type="submit" className="btn btn-primary">
                Make the draw
              </button>
            </form>
          ) : (
            <form action={resetFixtures.bind(null, tournament.id)}>
              <button type="submit" className="btn btn-ghost">
                Clear fixtures
              </button>
            </form>
          )}

          {tournament.format === "swiss" && !isDraft ? (
            <form action={pairNextRound.bind(null, tournament.id)}>
              <button type="submit" className="btn btn-ghost">
                Pair next round
              </button>
            </form>
          ) : null}

          {tournament.format === "groups_knockout" && !isDraft ? (
            <form action={promoteQualifiers.bind(null, tournament.id)}>
              <button type="submit" className="btn btn-ghost">
                Seat qualifiers
              </button>
            </form>
          ) : null}

          <form action={deleteTournament.bind(null, tournament.id)} className="ml-auto">
            <button type="submit" className="btn btn-danger">
              Delete tournament
            </button>
          </form>
        </div>
      </header>

      <nav className="flex gap-1 border-b border-line">
        {VIEWS.filter((item) => {
          if (item.key === "bracket") return hasBracket;
          if (item.key === "table") return hasTable;
          return true;
        }).map((item) => (
          <Link
            key={item.key}
            href={`/tournaments/${tournament.id}?view=${item.key}`}
            className="-mb-px border-b-2 px-4 py-2 text-sm font-semibold transition"
            style={{
              borderColor: view === item.key ? "var(--ink)" : "transparent",
              color: view === item.key ? "var(--ink)" : "var(--muted)",
            }}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {view === "fixtures" ? (
        fixtures.length === 0 ? (
          <Empty
            title="No fixtures yet"
            hint={
              tournament.participants.length < 2
                ? "Add at least two entries, then make the draw."
                : "Make the draw and every fixture appears here, ready for results."
            }
          />
        ) : (
          <div className="space-y-6">
            {rounds.map((round) => {
              const inRound = fixtures.filter((match) => match.round === round);
              return (
                <section key={round}>
                  <p className="eyebrow mb-2">{inRound[0]?.round_name ?? `Round ${round}`}</p>
                  <div className="card overflow-hidden">
                    {inRound.map((match) => (
                      <ScoreStrip key={match.id} match={match} action={scoreAction(match)} showRound={false} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )
      ) : null}

      {view === "table" ? (
        standings && standings.length > 0 ? (
          <StandingsTable rows={standings} unit={sport?.scoring.unit ?? "points"} />
        ) : (
          <Empty title="The table is empty" hint="It fills in as results come in." />
        )
      ) : null}

      {view === "bracket" ? (
        <BracketBoard
          matches={fixtures.filter((match) => KNOCKOUT_STAGES.includes(match.stage))}
          actions={Object.fromEntries(
            fixtures
              .filter((match) => KNOCKOUT_STAGES.includes(match.stage))
              .map((match) => [match.id, scoreAction(match)]),
          )}
          tournamentId={tournament.id}
        />
      ) : null}

      {view === "lineup" ? (
        <div className="card overflow-hidden">
          {tournament.participants.map((participant, index) => (
            <div
              key={participant.pid ?? participant.name}
              className="flex items-center gap-4 border-b border-line px-4 py-3 last:border-0"
            >
              <span className="font-mono text-sm text-muted">{String(index + 1).padStart(2, "0")}</span>
              <span
                className="h-6 w-1.5 rounded-full"
                style={{ backgroundColor: participant.color ?? "var(--line)" }}
              />
              <span className="flex-1 font-medium">{participant.name}</span>
              <span className="board-head">{participant.type}</span>
              {participant.seed ? (
                <span className="font-mono text-sm text-muted">Seed {participant.seed}</span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
