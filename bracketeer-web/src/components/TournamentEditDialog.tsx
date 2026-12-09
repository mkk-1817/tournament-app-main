"use client";

import { useActionState, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { updateTournament, type FormState } from "@/lib/actions";
import type { Tournament } from "@/lib/types";

export function TournamentEditDialog({ tournament }: { tournament: Tournament }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    updateTournament.bind(null, tournament.id),
    {},
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (state.message) setOpen(false);
  }, [state.message]);

  const startsValue = tournament.starts_at
    ? new Date(tournament.starts_at).toISOString().slice(0, 16)
    : "";

  const modal = open ? (
    <div
      className="fixed inset-0 z-[9999] grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Edit tournament"
    >
      <div className="card w-full max-w-lg border border-line bg-neutral-900 p-6 shadow-2xl">
        <p className="eyebrow">Tournament settings</p>
        <h2 className="mt-1 text-xl font-bold">Edit {tournament.name}</h2>

        <form action={formAction} className="mt-4 space-y-4">
          <label className="block">
            <span className="label">Name</span>
            <input name="name" required minLength={3} className="field" defaultValue={tournament.name} />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Starts</span>
              <input type="datetime-local" name="starts_at" className="field" defaultValue={startsValue} />
            </label>
            <label className="block">
              <span className="label">Venue</span>
              <input name="venue" className="field" defaultValue={tournament.venue ?? ""} />
            </label>
          </div>

          <label className="block">
            <span className="label">Status</span>
            <select name="status" className="field" defaultValue={tournament.status}>
              <option value="draft">Draft</option>
              <option value="ready">Ready</option>
              <option value="in_progress">Running</option>
              <option value="completed">Finished</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>

          <label className="block">
            <span className="label">Description</span>
            <textarea name="description" rows={2} className="field" defaultValue={tournament.description ?? ""} />
          </label>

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
              {pending ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)}>
        Edit details
      </button>
      {mounted && modal ? createPortal(modal, document.body) : null}
    </>
  );
}
