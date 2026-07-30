import { TournamentForm } from "@/components/TournamentForm";
import { apiSafe } from "@/lib/api";
import type { Sport, Team, User } from "@/lib/types";

export default async function NewTournamentPage() {
  const [sports, teams, players] = await Promise.all([
    apiSafe<Sport[]>("/sports"),
    apiSafe<Team[]>("/teams?limit=300"),
    apiSafe<User[]>("/users?limit=300"),
  ]);

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">Step one of two</p>
        <h1 className="mt-1 text-3xl font-extrabold uppercase">New tournament</h1>
        <p className="mt-2 max-w-prose text-sm text-muted">
          Set the shape of the competition here. The draw happens on the next screen, so you can
          still change the line-up before any fixture is made.
        </p>
      </header>

      <TournamentForm sports={sports ?? []} teams={teams ?? []} players={players ?? []} />
    </div>
  );
}
