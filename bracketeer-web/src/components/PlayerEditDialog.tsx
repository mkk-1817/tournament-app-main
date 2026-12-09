"use client";

import { useActionState, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { updateUser, type FormState } from "@/lib/actions";
import type { User } from "@/lib/types";

export function PlayerEditDialog({
  player,
  isAdmin,
}: {
  player: User;
  isAdmin: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    updateUser.bind(null, player.id),
    {},
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (state.message) setOpen(false);
  }, [state.message]);

  const modal = open ? (
    <div
      className="fixed inset-0 z-[9999] grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Edit player"
    >
      <div className="card w-full max-w-md border border-line bg-neutral-900 p-6 shadow-2xl">
        <p className="eyebrow">Account</p>
        <h2 className="mt-1 text-xl font-bold">Edit {player.name}</h2>

        <form action={formAction} className="mt-4 space-y-4">
          <label className="block">
            <span className="label">Name</span>
            <input name="name" required minLength={2} className="field" defaultValue={player.name} />
          </label>
          <label className="block">
            <span className="label">Handle</span>
            <input name="handle" className="field" defaultValue={player.handle ?? ""} />
          </label>

          {isAdmin ? (
            <label className="block">
              <span className="label">Role</span>
              <select name="role" className="field" defaultValue={player.role}>
                <option value="player">Player</option>
                <option value="organizer">Organizer</option>
                <option value="admin">Admin</option>
              </select>
            </label>
          ) : null}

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
              {pending ? "Saving…" : "Save profile"}
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button type="button" className="btn btn-ghost px-2.5 py-1 text-xs" onClick={() => setOpen(true)}>
        Edit
      </button>
      {mounted && modal ? createPortal(modal, document.body) : null}
    </>
  );
}
