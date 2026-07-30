import type { MatchStatus, TournamentStatus } from "@/lib/types";
import { MATCH_STATUS_LABELS, STATUS_LABELS } from "@/lib/ui";

const TONE: Record<string, { dot: string; text: string }> = {
  in_progress: { dot: "var(--live)", text: "var(--ink)" },
  live: { dot: "var(--live)", text: "var(--live)" },
  completed: { dot: "var(--ink)", text: "var(--muted)" },
  draft: { dot: "var(--hold)", text: "var(--muted)" },
  ready: { dot: "var(--mark)", text: "var(--ink)" },
  cancelled: { dot: "var(--loss)", text: "var(--loss)" },
  walkover: { dot: "var(--hold)", text: "var(--muted)" },
  bye: { dot: "var(--line)", text: "var(--muted)" },
  pending: { dot: "var(--line)", text: "var(--muted)" },
  scheduled: { dot: "var(--mark)", text: "var(--ink)" },
};

export function TournamentPill({ status }: { status: TournamentStatus }) {
  const tone = TONE[status] ?? TONE.scheduled;
  return (
    <span className="pill" style={{ color: tone.text }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tone.dot }} />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function MatchPill({ status }: { status: MatchStatus }) {
  const tone = TONE[status] ?? TONE.scheduled;
  return (
    <span className="pill" style={{ color: tone.text }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tone.dot }} />
      {MATCH_STATUS_LABELS[status]}
    </span>
  );
}
