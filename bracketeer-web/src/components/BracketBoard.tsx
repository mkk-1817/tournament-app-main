import type { Match } from "@/lib/types";
import { statusRule } from "@/lib/ui";

const STAGE_TITLES: Record<string, string> = {
  main: "Knockout",
  losers: "Losers bracket",
  grand_final: "Grand final",
  third_place: "Third place",
};

function BracketCard({ match, action }: { match: Match; action?: React.ReactNode }) {
  const decided = match.status === "completed" || match.status === "walkover";

  return (
    <div className="card w-60 shrink-0" style={{ borderLeft: `4px solid ${statusRule(match.status)}` }}>
      <p className="board-head truncate border-b border-line px-3 py-1.5">
        {match.round_name} · {match.slot}
      </p>
      {(["home", "away"] as const).map((slot) => {
        const side = match[slot];
        const won = decided && match.winner_id === side.participant_id;
        const score = slot === "home" ? match.home_score : match.away_score;
        return (
          <div
            key={slot}
            className="flex items-center justify-between gap-2 border-b border-line px-3 py-2 last:border-0"
          >
            <span className={`truncate text-sm ${won ? "font-bold" : ""}`}>
              {side.name ?? <span className="italic text-muted">{side.source ?? "To be decided"}</span>}
            </span>
            <span className="strip-score" data-win={won}>
              {score ?? "–"}
            </span>
          </div>
        );
      })}
      {action ? <div className="px-3 py-2">{action}</div> : null}
    </div>
  );
}

export function BracketBoard({
  matches,
  actions,
}: {
  matches: Match[];
  actions?: Record<string, React.ReactNode>;
}) {
  const stages = ["main", "losers", "grand_final", "third_place"].filter((stage) =>
    matches.some((match) => match.stage === stage),
  );

  return (
    <div className="space-y-8">
      {stages.map((stage) => {
        const inStage = matches.filter((match) => match.stage === stage);
        const rounds = Array.from(new Set(inStage.map((match) => match.round))).sort((a, b) => a - b);
        return (
          <section key={stage}>
            <h3 className="mb-3 text-sm font-bold uppercase tracking-[0.14em]">{STAGE_TITLES[stage]}</h3>
            <div className="flex gap-4 overflow-x-auto pb-2">
              {rounds.map((round) => (
                <div key={round} className="flex flex-col gap-3">
                  <p className="eyebrow">
                    {inStage.find((match) => match.round === round)?.round_name ?? `Round ${round}`}
                  </p>
                  {inStage
                    .filter((match) => match.round === round)
                    .map((match) => (
                      <BracketCard key={match.id} match={match} action={actions?.[match.id]} />
                    ))}
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
