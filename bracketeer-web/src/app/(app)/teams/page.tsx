import { ConfirmButton } from "@/components/ConfirmButton";
import { Empty } from "@/components/Empty";
import { TeamEditDialog } from "@/components/TeamEditDialog";
import { TeamForm } from "@/components/TeamForm";
import { apiSafe } from "@/lib/api";
import { deleteTeam } from "@/lib/actions";
import { requireUser } from "@/lib/session";
import type { Sport, Team, User } from "@/lib/types";
import { initials } from "@/lib/ui";

export default async function TeamsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
  const user = await requireUser();
  const [teams, sports, players] = await Promise.all([
    apiSafe<Team[]>("/teams?limit=300"),
    apiSafe<Sport[]>("/sports"),
    apiSafe<User[]>("/users?limit=300"),
  ]);

  const sportOf = new Map((sports ?? []).map((sport) => [sport.key, sport]));
  const playerOf = new Map((players ?? []).map((player) => [player.id, player]));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Squads, pairs and doubles partners</p>
          <h1 className="mt-1 text-3xl font-extrabold uppercase">Teams</h1>
        </div>
        <TeamForm sports={sports ?? []} players={players ?? []} />
      </header>

      {notice ? (
        <p className="card px-4 py-2 text-sm" style={{ borderColor: "var(--mark)" }}>
          {notice}
        </p>
      ) : null}

      {teams && teams.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {teams.map((team) => {
            const canEdit =
              user.role === "admin" ||
              !team.created_by ||
              team.created_by === user.id ||
              team.captain_id === user.id;

            return (
              <article key={team.id} className="card p-4">
                <div className="flex items-start gap-3">
                  <span
                    className="mt-1 h-8 w-1.5 rounded-full"
                    style={{ backgroundColor: team.color ?? "var(--mark)" }}
                  />
                  <div className="flex-1">
                    <h2 className="font-bold">{team.name}</h2>
                    <p className="board-head mt-0.5">
                      {sportOf.get(team.sport_key)?.name ?? team.sport_key}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {team.member_ids.map((memberId) => {
                    const player = playerOf.get(memberId);
                    return (
                      <span
                        key={memberId}
                        className="grid h-7 w-7 place-items-center rounded-full font-mono text-[10px] font-bold text-white"
                        style={{ backgroundColor: player?.avatar_color ?? "var(--muted)" }}
                        title={player?.name ?? "Unknown player"}
                      >
                        {initials(player?.name ?? "??")}
                      </span>
                    );
                  })}
                  {team.member_ids.length === 0 ? (
                    <span className="text-sm text-muted">No players yet</span>
                  ) : null}
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-xs text-muted">{team.home_venue ?? "No home venue"}</span>
                  {canEdit ? (
                    <div className="flex items-center gap-3">
                      <TeamEditDialog team={team} players={players ?? []} />
                      <form action={deleteTeam.bind(null, team.id)}>
                        <ConfirmButton
                          message={`Delete team "${team.name}"?`}
                          className="text-xs text-muted transition hover:text-loss"
                        >
                          Delete
                        </ConfirmButton>
                      </form>
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <Empty
          title="No teams yet"
          hint="Create a team, add its players, and it becomes available to every tournament in that sport."
        />
      )}
    </div>
  );
}
