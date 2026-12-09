"use client";

import { useActionState, useState } from "react";

import { createTeam, type FormState } from "@/lib/actions";
import type { Sport, User } from "@/lib/types";

export function TeamForm({ sports, players }: { sports: Sport[]; players: User[] }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createTeam, {});
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
        New team
      </button>
    );
  }

  return (
    <form action={formAction} className="card w-full space-y-4 p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">Team name</span>
          <input name="name" required minLength={2} className="field" placeholder="Table Titans" />
        </label>
        <label className="block">
          <span className="label">Sport</span>
          <select name="sport_key" className="field" defaultValue={sports[0]?.key}>
            {sports.map((sport) => (
              <option key={sport.key} value={sport.key}>
                {sport.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Colour</span>
          <input name="color" type="color" defaultValue="#2a3ae0" className="field h-10 p-1" />
        </label>
        <label className="block">
          <span className="label">Home venue</span>
          <input name="home_venue" className="field" placeholder="Break room" />
        </label>
      </div>

      <div>
        <span className="label">Players</span>
        <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-line p-2">
          {players.map((player) => (
            <label key={player.id} className="flex cursor-pointer items-center gap-3 rounded px-2 py-1 text-sm hover:bg-slate-800/50">
              <input type="checkbox" name="member_ids" value={player.id} className="h-4 w-4" />
              {player.name}
              <span className="ml-auto font-mono text-[11px] text-muted">{player.handle}</span>
            </label>
          ))}
        </div>
      </div>

      {state.error ? (
        <p className="rounded-md border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-sm text-rose-300">
          {state.error}
        </p>
      ) : null}
      {state.message ? <p className="text-sm text-muted">{state.message}</p> : null}

      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
          Close
        </button>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Saving…" : "Create team"}
        </button>
      </div>
    </form>
  );
}
