"use client";

import { useActionState, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { updateTeam, type FormState } from "@/lib/actions";
import type { Team, User } from "@/lib/types";

export function TeamEditDialog({ team, players }: { team: Team; players: User[] }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    updateTeam.bind(null, team.id),
    {},
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (state.message) setOpen(false);
  }, [state.message]);

  const members = new Set(team.member_ids);

  const modal = open ? (
    <div
      className="fixed inset-0 z-[9999] grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Edit team"
    >
      <div className="card w-full max-w-lg border border-line bg-neutral-900 p-6 shadow-2xl">
        <p className="eyebrow">Team roster</p>
        <h2 className="mt-1 text-xl font-bold">Edit {team.name}</h2>

        <form action={formAction} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Team name</span>
              <input name="name" required minLength={2} className="field" defaultValue={team.name} />
            </label>
            <label className="block">
              <span className="label">Colour</span>
              <input name="color" type="color" defaultValue={team.color ?? "#2a3ae0"} className="field h-10 p-1" />
            </label>
          </div>

          <label className="block">
            <span className="label">Home venue</span>
            <input name="home_venue" className="field" defaultValue={team.home_venue ?? ""} />
          </label>

          <div>
            <span className="label">Players</span>
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-line p-2">
              {players.map((player) => (
                <label
                  key={player.id}
                  className="flex cursor-pointer items-center gap-3 rounded px-2 py-1 text-sm hover:bg-slate-800/50"
                >
                  <input
                    type="checkbox"
                    name="member_ids"
                    value={player.id}
                    defaultChecked={members.has(player.id)}
                    className="h-4 w-4"
                  />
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

          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={pending}>
              {pending ? "Saving…" : "Save team"}
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button type="button" className="text-xs text-muted transition hover:text-ink" onClick={() => setOpen(true)}>
        Edit
      </button>
      {mounted && modal ? createPortal(modal, document.body) : null}
    </>
  );
}
