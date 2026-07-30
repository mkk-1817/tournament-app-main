"use client";

import { useActionState, useEffect, useState } from "react";

import { submitScore, type FormState } from "@/lib/actions";
import type { Match, ScoringProfile } from "@/lib/types";

export function ScoreDialog({
  match,
  tournamentId,
  profile,
  bestOf,
}: {
  match: Match;
  tournamentId: string;
  profile: ScoringProfile;
  bestOf: number;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    submitScore.bind(null, tournamentId, match.id),
    {},
  );

  const decided = match.status === "completed" || match.status === "walkover";
  const setCount = Math.max(bestOf, profile.mode === "sets" ? (profile.sets_to_win ?? 2) * 2 - 1 : 1);

  useEffect(() => {
    if (state.message) setOpen(false);
  }, [state.message]);

  return (
    <>
      <button type="button" className="btn btn-ghost px-3 py-1 text-xs" onClick={() => setOpen(true)}>
        {decided ? "Edit result" : "Add result"}
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Enter the result"
        >
          <div className="card w-full max-w-lg p-6 shadow-card">
            <p className="eyebrow">{match.round_name}</p>
            <h2 className="mt-1 text-xl font-bold">
              {match.home.name} vs {match.away.name}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {profile.mode === "sets"
                ? `Enter each game to ${profile.target_score ?? 21}. Leave unplayed games blank.`
                : `Enter ${profile.unit} for each side.`}
            </p>

            <form action={formAction} className="mt-5 space-y-4">
              <input type="hidden" name="mode" value={profile.mode} />

              {profile.mode === "sets" ? (
                <div className="space-y-2">
                  {Array.from({ length: setCount }).map((_, index) => (
                    <div key={index} className="flex items-center gap-3">
                      <span className="board-head w-16">Game {index + 1}</span>
                      <input
                        type="number"
                        min={0}
                        name={`set_home_${index}`}
                        className="field w-20 text-center font-mono"
                        defaultValue={match.sets?.[index]?.home ?? ""}
                        aria-label={`${match.home.name} game ${index + 1}`}
                      />
                      <span className="text-muted">–</span>
                      <input
                        type="number"
                        min={0}
                        name={`set_away_${index}`}
                        className="field w-20 text-center font-mono"
                        defaultValue={match.sets?.[index]?.away ?? ""}
                        aria-label={`${match.away.name} game ${index + 1}`}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-end gap-3">
                  <label className="flex-1">
                    <span className="label">{match.home.name}</span>
                    <input
                      type="number"
                      min={0}
                      name="home_score"
                      required
                      className="field text-center font-mono text-lg"
                      defaultValue={match.home_score ?? ""}
                    />
                  </label>
                  <span className="pb-3 text-muted">–</span>
                  <label className="flex-1">
                    <span className="label">{match.away.name}</span>
                    <input
                      type="number"
                      min={0}
                      name="away_score"
                      required
                      className="field text-center font-mono text-lg"
                      defaultValue={match.away_score ?? ""}
                    />
                  </label>
                </div>
              )}

              <label className="block">
                <span className="label">Walkover</span>
                <select name="walkover_winner" className="field" defaultValue="">
                  <option value="">Nobody, the match was played</option>
                  <option value={match.home.participant_id ?? ""}>{match.home.name} advances</option>
                  <option value={match.away.participant_id ?? ""}>{match.away.name} advances</option>
                </select>
              </label>

              {state.error ? (
                <p className="rounded-md px-3 py-2 text-sm" style={{ backgroundColor: "#fdeced", color: "var(--loss)" }}>
                  {state.error}
                </p>
              ) : null}

              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={pending}>
                  {pending ? "Saving…" : "Save result"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
