import type { Match, MatchStatus, TournamentFormat, TournamentStatus } from "@/lib/types";

export const FORMAT_LABELS: Record<TournamentFormat, string> = {
  round_robin: "Round robin",
  single_elimination: "Single elimination",
  double_elimination: "Double elimination",
  swiss: "Swiss",
  groups_knockout: "Groups + knockout",
  ladder: "Ladder",
};

export const FORMAT_BLURBS: Record<TournamentFormat, string> = {
  round_robin: "Everyone plays everyone. One table, no eliminations.",
  single_elimination: "Lose once and you are out. Seeded draw with byes.",
  double_elimination: "A second life in the losers bracket before you are out.",
  swiss: "Fixed rounds, paired on score, nobody goes home early.",
  groups_knockout: "Groups first, then the qualifiers meet in a bracket.",
  ladder: "No fixed draw. Add challenge matches as they are agreed.",
};

export const STATUS_LABELS: Record<TournamentStatus, string> = {
  draft: "Draft",
  ready: "Ready",
  in_progress: "Running",
  completed: "Finished",
  cancelled: "Cancelled",
};

export const MATCH_STATUS_LABELS: Record<MatchStatus, string> = {
  pending: "Waiting",
  scheduled: "To play",
  live: "Live",
  completed: "Result in",
  walkover: "Walkover",
  bye: "Bye",
};

/** Colour of the rule down the left edge of a score strip. */
export function statusRule(status: MatchStatus): string {
  switch (status) {
    case "live":
      return "var(--live)";
    case "completed":
    case "walkover":
      return "var(--ink)";
    case "bye":
      return "var(--muted)";
    case "pending":
      return "var(--line)";
    default:
      return "var(--mark)";
  }
}

export function formatKickoff(value?: string | null): string {
  if (!value) return "Time to be set";
  const date = new Date(value);
  return date.toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDay(value?: string | null): string {
  if (!value) return "Date to be set";
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function setSummary(match: Match): string {
  if (!match.sets?.length) return "";
  return match.sets.map((set) => `${set.home}-${set.away}`).join("  ");
}

export function isPlayable(match: Match): boolean {
  return (
    Boolean(match.home.participant_id) &&
    Boolean(match.away.participant_id) &&
    ["scheduled", "live", "completed", "walkover"].includes(match.status)
  );
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
