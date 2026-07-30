import { MatchPill } from "@/components/StatusPill";
import type { Match } from "@/lib/types";
import { formatKickoff, setSummary, statusRule } from "@/lib/ui";

function SideName({
  name,
  source,
  seed,
  won,
  align,
}: {
  name?: string | null;
  source?: string | null;
  seed?: number | null;
  won: boolean;
  align: "left" | "right";
}) {
  return (
    <div className={align === "right" ? "text-right" : "text-left"}>
      <p className={`truncate text-sm ${won ? "font-bold text-ink" : "text-ink"}`}>
        {name ?? <span className="italic text-muted">{source ?? "To be decided"}</span>}
      </p>
      {seed ? <p className="font-mono text-[11px] text-muted">Seed {seed}</p> : null}
    </div>
  );
}

export function ScoreStrip({
  match,
  action,
  showRound = true,
}: {
  match: Match;
  action?: React.ReactNode;
  showRound?: boolean;
}) {
  const decided = match.status === "completed" || match.status === "walkover";
  const homeWon = decided && match.winner_id === match.home.participant_id;
  const awayWon = decided && match.winner_id === match.away.participant_id;
  const sets = setSummary(match);

  return (
    <div className="strip" style={{ borderLeftColor: statusRule(match.status) }}>
      {showRound ? (
        <div className="hidden w-40 shrink-0 flex-col justify-center py-3 sm:flex">
          <p className="board-head truncate">{match.round_name}</p>
          <p className="text-[11px] text-muted">{formatKickoff(match.scheduled_at)}</p>
        </div>
      ) : null}

      <div className="grid flex-1 grid-cols-[1fr_auto_1fr] items-center gap-3 py-3">
        <SideName
          name={match.home.name}
          source={match.home.source}
          seed={match.home.seed}
          won={homeWon}
          align="right"
        />
        <div className="flex flex-col items-center gap-1">
          <div className="flex items-center gap-1">
            <span className="strip-score" data-win={homeWon}>
              {match.home_score ?? "–"}
            </span>
            <span className="strip-score" data-win={awayWon}>
              {match.away_score ?? "–"}
            </span>
          </div>
          {sets ? <p className="font-mono text-[10px] text-muted">{sets}</p> : null}
        </div>
        <SideName
          name={match.away.name}
          source={match.away.source}
          seed={match.away.seed}
          won={awayWon}
          align="left"
        />
      </div>

      <div className="flex shrink-0 items-center gap-2 py-3">
        {match.court ? <span className="board-head hidden md:inline">{match.court}</span> : null}
        {decided ? null : <MatchPill status={match.status} />}
        {action}
      </div>
    </div>
  );
}
