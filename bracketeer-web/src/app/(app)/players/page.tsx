import { Empty } from "@/components/Empty";
import { PlayerEditDialog } from "@/components/PlayerEditDialog";
import { apiSafe } from "@/lib/api";
import { requireUser } from "@/lib/session";
import type { Team, User } from "@/lib/types";
import { initials } from "@/lib/ui";

export default async function PlayersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const current = await requireUser();
  const [players, teams] = await Promise.all([
    apiSafe<User[]>(`/users?limit=300${q ? `&q=${encodeURIComponent(q)}` : ""}`),
    apiSafe<Team[]>("/teams?limit=300"),
  ]);

  const teamsOf = new Map<string, string[]>();
  for (const team of teams ?? []) {
    for (const memberId of team.member_ids) {
      teamsOf.set(memberId, [...(teamsOf.get(memberId) ?? []), team.name]);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Everyone who turns up</p>
          <h1 className="mt-1 text-3xl font-extrabold uppercase">Players</h1>
        </div>
        <form className="flex gap-2">
          <input name="q" defaultValue={q ?? ""} className="field w-56" placeholder="Search by name" />
          <button type="submit" className="btn btn-ghost">
            Search
          </button>
        </form>
      </header>

      {players && players.length > 0 ? (
        <div className="card overflow-hidden">
          {players.map((player) => {
            const canEdit = current.role === "admin" || current.id === player.id;
            return (
              <div key={player.id} className="flex items-center gap-4 border-b border-line px-4 py-3 last:border-0">
                <span
                  className="grid h-9 w-9 place-items-center rounded-full font-mono text-xs font-bold text-white"
                  style={{ backgroundColor: player.avatar_color ?? "var(--mark)" }}
                >
                  {initials(player.name)}
                </span>
                <div className="min-w-40 flex-1">
                  <p className="font-medium">{player.name}</p>
                  <p className="text-xs text-muted">{player.email}</p>
                </div>
                <p className="hidden flex-1 text-sm text-muted sm:block">
                  {teamsOf.get(player.id)?.join(", ") ?? "No team yet"}
                </p>
                <span className="pill">{player.role}</span>
                {canEdit ? (
                  <PlayerEditDialog player={player} isAdmin={current.role === "admin"} />
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <Empty
          title="Nobody found"
          hint="Players appear here once they register, or when an organizer adds them."
        />
      )}
    </div>
  );
}
