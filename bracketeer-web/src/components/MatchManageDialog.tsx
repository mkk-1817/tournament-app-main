"use client";

import { useActionState, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteMatchAction, rescheduleMatch, type FormState } from "@/lib/actions";
import type { Match } from "@/lib/types";

export function MatchManageDialog({
  match,
  tournamentId,
  canDelete,
}: {
  match: Match;
  tournamentId: string;
  canDelete: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    rescheduleMatch.bind(null, tournamentId, match.id),
    {},
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (state.message) setOpen(false);
  }, [state.message]);

  const kickoffValue = match.scheduled_at
    ? new Date(match.scheduled_at).toISOString().slice(0, 16)
    : "";

  const modal = open ? (
    <div
      className="fixed inset-0 z-[9999] grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Schedule match"
    >
      <div className="card w-full max-w-md border border-line bg-neutral-900 p-6 shadow-2xl">
        <p className="eyebrow">{match.round_name}</p>
        <h2 className="mt-1 text-lg font-bold">
          {match.home.name ?? "TBD"} vs {match.away.name ?? "TBD"}
        </h2>

        <form action={formAction} className="mt-4 space-y-4">
          <label className="block">
            <span className="label">Kickoff time</span>
            <input type="datetime-local" name="scheduled_at" className="field" defaultValue={kickoffValue} />
          </label>
          <label className="block">
            <span className="label">Court / table</span>
            <input name="court" className="field" defaultValue={match.court ?? ""} placeholder="Court 1" />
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
              {pending ? "Saving…" : "Save schedule"}
            </button>
          </div>
        </form>

        {canDelete ? (
          <form
            action={deleteMatchAction.bind(null, tournamentId, match.id)}
            className="mt-4 border-t border-line pt-4"
          >
            <ConfirmButton
              message="Delete this match?"
              className="btn btn-danger w-full text-xs"
            >
              Delete match
            </ConfirmButton>
          </form>
        ) : null}
      </div>
    </div>
  ) : null;

  return (
    <>
      <button type="button" className="btn btn-ghost px-2.5 py-1 text-xs" onClick={() => setOpen(true)}>
        Schedule
      </button>
      {mounted && modal ? createPortal(modal, document.body) : null}
    </>
  );
}
