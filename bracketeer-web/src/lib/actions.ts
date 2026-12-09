"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { api, ApiError } from "@/lib/api";
import { clearToken, setToken } from "@/lib/session";
import type { Participant, Tournament, User } from "@/lib/types";

export type FormState = { error?: string; message?: string };

function fail(error: unknown): FormState {
  return { error: error instanceof ApiError ? error.message : "Something went wrong, try again" };
}

const text = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
const number = (data: FormData, key: string, fallback: number) => {
  const value = Number(data.get(key));
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

export async function signIn(_: FormState, data: FormData): Promise<FormState> {
  let token: string;
  try {
    const result = await api<{ access_token: string; user: User }>("/auth/login", {
      method: "POST",
      auth: false,
      body: JSON.stringify({ email: text(data, "email"), password: text(data, "password") }),
    });
    token = result.access_token;
  } catch (error) {
    return fail(error);
  }
  await setToken(token);
  redirect("/dashboard");
}

export async function signUp(_: FormState, data: FormData): Promise<FormState> {
  let token: string;
  try {
    const result = await api<{ access_token: string; user: User }>("/auth/register", {
      method: "POST",
      auth: false,
      body: JSON.stringify({
        name: text(data, "name"),
        email: text(data, "email"),
        password: text(data, "password"),
        role: text(data, "role") || "organizer",
      }),
    });
    token = result.access_token;
  } catch (error) {
    return fail(error);
  }
  await setToken(token);
  redirect("/dashboard");
}

export async function signOut(): Promise<void> {
  await clearToken();
  redirect("/login");
}

export async function createTournament(_: FormState, data: FormData): Promise<FormState> {
  let participants: Participant[] = [];
  try {
    participants = JSON.parse(text(data, "participants") || "[]");
  } catch {
    return { error: "Invalid participant list submitted" };
  }

  const startsAtRaw = text(data, "starts_at");
  let startsAtIso: string | null = null;
  if (startsAtRaw) {
    const parsed = new Date(startsAtRaw);
    if (Number.isNaN(parsed.getTime())) {
      return { error: "Invalid start date/time" };
    }
    startsAtIso = parsed.toISOString();
  }

  let tournament: Tournament;

  try {
    tournament = await api<Tournament>("/tournaments", {
      method: "POST",
      body: JSON.stringify({
        name: text(data, "name"),
        sport_key: text(data, "sport_key"),
        format: text(data, "format"),
        participant_type: text(data, "participant_type") || "team",
        description: text(data, "description") || null,
        venue: text(data, "venue") || null,
        starts_at: startsAtIso,
        participants,
        config: {
          legs: number(data, "legs", 1),
          groups_count: number(data, "groups_count", 2),
          advance_per_group: number(data, "advance_per_group", 2),
          knockout_format: text(data, "knockout_format") || "single_elimination",
          swiss_rounds: number(data, "swiss_rounds", 5),
          third_place_match: data.get("third_place_match") === "on",
          best_of: number(data, "best_of", 1),
          seeding: text(data, "seeding") || "as_entered",
          team_size: number(data, "team_size", 1),
          courts: number(data, "courts", 1),
          match_minutes: number(data, "match_minutes", 30),
        },
      }),
    });
  } catch (error) {
    return fail(error);
  }

  revalidatePath("/tournaments");
  redirect(`/tournaments/${tournament.id}`);
}

/** Draw, reset, pair and promote are triggered by plain forms, so they redirect with a notice. */
async function runAndNotify(
  tournamentId: string,
  work: () => Promise<unknown>,
  done: string,
): Promise<never> {
  let notice = done;
  try {
    await work();
  } catch (error) {
    notice = error instanceof ApiError ? error.message : "That did not work, try again";
  }
  revalidatePath(`/tournaments/${tournamentId}`);
  redirect(`/tournaments/${tournamentId}?notice=${encodeURIComponent(notice)}`);
}

export async function generateFixtures(tournamentId: string): Promise<never> {
  return runAndNotify(
    tournamentId,
    () => api(`/tournaments/${tournamentId}/fixtures`, { method: "POST" }),
    "The draw is made",
  );
}

export async function resetFixtures(tournamentId: string): Promise<never> {
  return runAndNotify(
    tournamentId,
    () => api(`/tournaments/${tournamentId}/fixtures`, { method: "DELETE" }),
    "Fixtures cleared, back to draft",
  );
}

export async function pairNextRound(tournamentId: string): Promise<never> {
  return runAndNotify(
    tournamentId,
    () => api(`/tournaments/${tournamentId}/rounds`, { method: "POST" }),
    "The next Swiss round is paired",
  );
}

export async function promoteQualifiers(tournamentId: string): Promise<never> {
  return runAndNotify(
    tournamentId,
    () => api(`/tournaments/${tournamentId}/promote`, { method: "POST" }),
    "Qualifiers are seated in the bracket",
  );
}

export async function saveParticipants(
  tournamentId: string,
  participants: Participant[],
): Promise<FormState> {
  try {
    await api(`/tournaments/${tournamentId}/participants`, {
      method: "PUT",
      body: JSON.stringify({ participants }),
    });
  } catch (error) {
    return fail(error);
  }
  revalidatePath(`/tournaments/${tournamentId}`);
  return { message: "Line-up saved" };
}

export async function submitScore(
  tournamentId: string,
  matchId: string,
  _: FormState,
  data: FormData,
): Promise<FormState> {
  const mode = text(data, "mode");
  const walkover = text(data, "walkover_winner");

  const body: Record<string, unknown> = walkover
    ? { status: "walkover", walkover_winner: walkover }
    : { status: text(data, "status") || "completed" };

  if (!walkover && mode === "sets") {
    const sets: { home: number; away: number }[] = [];
    for (let index = 0; index < 9; index += 1) {
      const home = data.get(`set_home_${index}`);
      const away = data.get(`set_away_${index}`);
      if (home === null || away === null || home === "" || away === "") continue;
      sets.push({ home: Number(home), away: Number(away) });
    }
    body.sets = sets;
  } else if (!walkover) {
    body.home_score = Number(data.get("home_score"));
    body.away_score = Number(data.get("away_score"));
  }

  try {
    await api(`/matches/${matchId}/score`, { method: "POST", body: JSON.stringify(body) });
  } catch (error) {
    return fail(error);
  }
  revalidatePath(`/tournaments/${tournamentId}`);
  revalidatePath("/dashboard");
  return { message: "Result saved" };
}

export async function createTeam(_: FormState, data: FormData): Promise<FormState> {
  try {
    await api("/teams", {
      method: "POST",
      body: JSON.stringify({
        name: text(data, "name"),
        sport_key: text(data, "sport_key"),
        color: text(data, "color") || null,
        home_venue: text(data, "home_venue") || null,
        member_ids: data.getAll("member_ids").map(String),
      }),
    });
  } catch (error) {
    return fail(error);
  }
  revalidatePath("/teams");
  return { message: "Team created" };
}

export async function deleteTeam(teamId: string): Promise<void> {
  try {
    await api(`/teams/${teamId}`, { method: "DELETE" });
  } catch (error) {
    const message = error instanceof ApiError ? error.message : "Could not delete team";
    redirect(`/teams?notice=${encodeURIComponent(message)}`);
  }
  revalidatePath("/teams");
}

export async function updateTeam(teamId: string, _: FormState, data: FormData): Promise<FormState> {
  try {
    await api(`/teams/${teamId}`, {
      method: "PATCH",
      body: JSON.stringify({
        name: text(data, "name") || undefined,
        color: text(data, "color") || null,
        home_venue: text(data, "home_venue") || null,
        member_ids: data.getAll("member_ids").map(String),
      }),
    });
  } catch (error) {
    return fail(error);
  }
  revalidatePath("/teams");
  return { message: "Team updated" };
}

export async function deleteTournament(tournamentId: string): Promise<void> {
  try {
    await api(`/tournaments/${tournamentId}`, { method: "DELETE" });
  } catch (error) {
    const message = error instanceof ApiError ? error.message : "Could not delete tournament";
    redirect(`/tournaments/${tournamentId}?notice=${encodeURIComponent(message)}`);
  }
  revalidatePath("/tournaments");
  redirect("/tournaments");
}

export async function updateTournament(
  tournamentId: string,
  _: FormState,
  data: FormData,
): Promise<FormState> {
  const startsAtRaw = text(data, "starts_at");
  let startsAtIso: string | undefined;
  if (startsAtRaw) {
    const parsed = new Date(startsAtRaw);
    if (Number.isNaN(parsed.getTime())) return { error: "Invalid start date/time" };
    startsAtIso = parsed.toISOString();
  }

  const body: Record<string, unknown> = {
    name: text(data, "name") || undefined,
    venue: text(data, "venue") || null,
    description: text(data, "description") || null,
    status: text(data, "status") || undefined,
  };
  if (startsAtIso) body.starts_at = startsAtIso;

  try {
    await api(`/tournaments/${tournamentId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  } catch (error) {
    return fail(error);
  }
  revalidatePath(`/tournaments/${tournamentId}`);
  revalidatePath("/tournaments");
  return { message: "Tournament updated" };
}

export async function createManualMatch(
  tournamentId: string,
  _: FormState,
  data: FormData,
): Promise<FormState> {
  const homeId = text(data, "home_participant_id");
  const awayId = text(data, "away_participant_id");
  if (!homeId || !awayId) return { error: "Pick both participants" };
  if (homeId === awayId) return { error: "Pick two different participants" };

  try {
    await api("/matches", {
      method: "POST",
      body: JSON.stringify({
        tournament_id: tournamentId,
        home_participant_id: homeId,
        away_participant_id: awayId,
        round: number(data, "round", 1),
        round_name: text(data, "round_name") || "Challenge",
        stage: text(data, "stage") || "league",
        court: text(data, "court") || null,
      }),
    });
  } catch (error) {
    return fail(error);
  }
  revalidatePath(`/tournaments/${tournamentId}`);
  revalidatePath("/dashboard");
  return { message: "Match added" };
}

export async function rescheduleMatch(
  tournamentId: string,
  matchId: string,
  _: FormState,
  data: FormData,
): Promise<FormState> {
  const scheduledRaw = text(data, "scheduled_at");
  const court = text(data, "court");
  const body: Record<string, unknown> = {};
  if (scheduledRaw) {
    const parsed = new Date(scheduledRaw);
    if (Number.isNaN(parsed.getTime())) return { error: "Invalid kickoff time" };
    body.scheduled_at = parsed.toISOString();
  }
  if (court) body.court = court;
  if (Object.keys(body).length === 0) return { error: "Provide a kickoff time or court" };

  try {
    await api(`/matches/${matchId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  } catch (error) {
    return fail(error);
  }
  revalidatePath(`/tournaments/${tournamentId}`);
  revalidatePath("/dashboard");
  return { message: "Schedule saved" };
}

export async function deleteMatchAction(tournamentId: string, matchId: string): Promise<void> {
  try {
    await api(`/matches/${matchId}`, { method: "DELETE" });
  } catch (error) {
    const message = error instanceof ApiError ? error.message : "Could not delete match";
    redirect(`/tournaments/${tournamentId}?notice=${encodeURIComponent(message)}`);
  }
  revalidatePath(`/tournaments/${tournamentId}`);
  revalidatePath("/dashboard");
}

export async function updateUser(userId: string, _: FormState, data: FormData): Promise<FormState> {
  const body: Record<string, unknown> = {};
  const name = text(data, "name");
  const handle = text(data, "handle");
  const role = text(data, "role");
  if (name) body.name = name;
  if (handle) body.handle = handle;
  if (role) body.role = role;

  try {
    await api(`/users/${userId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  } catch (error) {
    return fail(error);
  }
  revalidatePath("/players");
  return { message: "Profile updated" };
}
