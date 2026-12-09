import Link from "next/link";
import { notFound } from "next/navigation";

import { BracketBoard } from "@/components/BracketBoard";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Empty } from "@/components/Empty";
import { LineupEditor } from "@/components/LineupEditor";
import { ManualMatchDialog } from "@/components/ManualMatchDialog";
import { MatchManageDialog } from "@/components/MatchManageDialog";
import { ScoreDialog } from "@/components/ScoreDialog";
import { ScoreStrip } from "@/components/ScoreStrip";
import { StandingsTable } from "@/components/StandingsTable";
import { TournamentPill } from "@/components/StatusPill";
import { TournamentEditDialog } from "@/components/TournamentEditDialog";
import { TournamentLiveSync } from "@/components/TournamentLiveSync";
import { api, ApiError, apiSafe } from "@/lib/api";
import {
  deleteTournament,
  generateFixtures,
  pairNextRound,
  promoteQualifiers,
  resetFixtures,
} from "@/lib/actions";
import { requireUser } from "@/lib/session";
import type { Match, Sport, StandingRow, Team, Tournament, User } from "@/lib/types";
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
  const user = await requireUser();

  let tournament: Tournament;
  try {
    tournament = await api<Tournament>(`/tournaments/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      notFound();
    }
    return (
      <div className="card border-rose-500/40 bg-rose-950/30 p-6">
        <p className="eyebrow text-rose-400">Connection error</p>
        <h1 className="mt-1 text-2xl font-extrabold uppercase">Could not load tournament</h1>
        <p className="mt-2 text-sm text-muted">
          {error instanceof ApiError ? error.message : "The API server is unreachable right now."}
        </p>
        <Link href="/tournaments" className="btn btn-ghost mt-4">
          Back to tournaments
        </Link>
      </div>
    );
  }

  const [matches, standings, sports, teams, players] = await Promise.all([
    apiSafe<Match[]>(`/tournaments/${tournament.id}/matches`),
    apiSafe<StandingRow[]>(`/tournaments/${tournament.id}/standings`),
    apiSafe<Sport[]>("/sports"),
    apiSafe<Team[]>(`/teams?sport=${encodeURIComponent(tournament.sport_key)}&limit=300`),
    apiSafe<User[]>("/users?limit=300"),
  ]);

  const canManage =
    user.role === "admin" ||
    (user.role === "organizer" && (!tournament.created_by || tournament.created_by === user.id));

  const sport = (sports ?? []).find((item) => item.key === tournament.sport_key);
  const fixtures = matches ?? [];
  const played = fixtures.filter((match) =>
    ["completed", "walkover", "bye"].includes(match.status),
  ).length;
  const isDraft = tournament.status === "draft" || (fixtures.length === 0 && tournament.format !== "ladder");
  const hasBracket = fixtures.some((match) => KNOCKOUT_STAGES.includes(match.stage));
  const hasTable =
    fixtures.some((match) => ["group", "league"].includes(match.stage)) ||
    tournament.format === "ladder";

  const scoreAction = (match: Match, includeSchedule = false) => {
    if (!canManage) return null;
    const scoreNode =
      sport && isPlayable(match) ? (
        <ScoreDialog
          match={match}
          tournamentId={tournament.id}
          profile={sport.scoring}
          bestOf={tournament.config.best_of}
        />
      ) : null;

    if (!includeSchedule) return scoreNode;

    return (
      <div className="flex items-center gap-1.5">
        {scoreNode}
        <MatchManageDialog
          match={match}
          tournamentId={tournament.id}
          canDelete={tournament.format === "ladder" || !match.next_match_id}
        />
      </div>
    );
  };

  const rounds = Array.from(new Set(fixtures.map((match) => match.round))).sort((a, b) => a - b);
  const nextRound = rounds.length > 0 ? rounds[rounds.length - 1] + 1 : 1;

  return (
    <div className="space-y-6">
      <TournamentLiveSync tournamentId={tournament.id} />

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

        {canManage ? (
          <div className="flex flex-wrap gap-2">
            {isDraft ? (
              <form action={generateFixtures.bind(null, tournament.id)}>
                <button type="submit" className="btn btn-primary">
                  Make the draw
                </button>
              </form>
            ) : (
              <form action={resetFixtures.bind(null, tournament.id)}>
                <ConfirmButton
                  message="Clear all fixtures and scores? This resets the tournament back to draft."
                  className="btn btn-ghost"
                >
                  Clear fixtures
                </ConfirmButton>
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

            <ManualMatchDialog
              tournamentId={tournament.id}
              participants={tournament.participants}
              defaultRound={tournament.format === "ladder" ? nextRound : 1}
            />

            <TournamentEditDialog tournament={tournament} />

            <form action={deleteTournament.bind(null, tournament.id)} className="ml-auto">
              <ConfirmButton
                message={`Delete "${tournament.name}" and all its fixtures? This cannot be undone.`}
                className="btn btn-danger"
              >
                Delete tournament
              </ConfirmButton>
            </form>
          </div>
        ) : null}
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
              tournament.format === "ladder"
                ? "Ladder tournaments have no fixed draw. Use Add match above to schedule a challenge."
                : tournament.participants.length < 2
                  ? "Add at least two entries in Line-up, then make the draw."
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
                      <ScoreStrip
                        key={match.id}
                        match={match}
                        action={scoreAction(match, true)}
                        showRound={false}
                      />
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
        <LineupEditor
          tournamentId={tournament.id}
          participantType={tournament.participant_type}
          initialParticipants={tournament.participants}
          teams={teams ?? []}
          players={players ?? []}
          editable={canManage && tournament.status === "draft" && fixtures.length === 0}
        />
      ) : null}
    </div>
  );
}
