"use client";

import { useActionState, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { createManualMatch, type FormState } from "@/lib/actions";
import type { Participant } from "@/lib/types";

export function ManualMatchDialog({
  tournamentId,
  participants,
  defaultRound = 1,
}: {
  tournamentId: string;
  participants: Participant[];
  defaultRound?: number;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    createManualMatch.bind(null, tournamentId),
    {},
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (state.message) setOpen(false);
  }, [state.message]);

  const selectable = participants.filter((p) => Boolean(p.pid));

  const modal = open ? (
    <div
      className="fixed inset-0 z-[9999] grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Add fixture"
    >
      <div className="card w-full max-w-lg border border-line bg-neutral-900 p-6 shadow-2xl">
        <p className="eyebrow">Manual fixture</p>
        <h2 className="mt-1 text-xl font-bold">Add challenge or friendly</h2>

        <form action={formAction} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Home</span>
              <select
                name="home_participant_id"
                className="field"
                defaultValue={selectable[0]?.pid ?? ""}
              >
                {selectable.map((p) => (
                  <option key={p.pid} value={p.pid}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label">Away</span>
              <select
                name="away_participant_id"
                className="field"
                defaultValue={selectable[1]?.pid ?? selectable[0]?.pid ?? ""}
              >
                {selectable.map((p) => (
                  <option key={p.pid} value={p.pid}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="label">Round</span>
              <input type="number" name="round" min={1} defaultValue={defaultRound} className="field" />
            </label>
            <label className="block">
              <span className="label">Label</span>
              <input name="round_name" defaultValue="Challenge" className="field" />
            </label>
            <label className="block">
              <span className="label">Court</span>
              <input name="court" placeholder="Court 1" className="field" />
            </label>
          </div>

          <input type="hidden" name="stage" value="league" />

          {state.error ? (
            <p className="rounded-md border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-sm text-rose-300">
              {state.error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={pending || selectable.length < 2}>
              {pending ? "Adding…" : "Add match"}
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        className="btn btn-ghost"
        disabled={selectable.length < 2}
        onClick={() => setOpen(true)}
      >
        Add match
      </button>
      {mounted && modal ? createPortal(modal, document.body) : null}
    </>
  );
}
