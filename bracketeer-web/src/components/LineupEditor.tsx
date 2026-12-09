"use client";

import { useState, useTransition } from "react";

import { saveParticipants } from "@/lib/actions";
import type { Participant, Team, User } from "@/lib/types";

export function LineupEditor({
  tournamentId,
  participantType,
  initialParticipants,
  teams,
  players,
  editable,
}: {
  tournamentId: string;
  participantType: "team" | "player";
  initialParticipants: Participant[];
  teams: Team[];
  players: User[];
  editable: boolean;
}) {
  const [entries, setEntries] = useState<Participant[]>(initialParticipants);
  const [guest, setGuest] = useState("");
  const [feedback, setFeedback] = useState<{ error?: string; message?: string }>({});
  const [pending, startTransition] = useTransition();

  const options =
    participantType === "team"
      ? teams.map((t) => ({ id: t.id, name: t.name, color: t.color ?? null }))
      : players.map((p) => ({ id: p.id, name: p.name, color: p.avatar_color ?? null }));

  const chosenNames = new Set(entries.map((e) => e.name.trim().toLowerCase()));

  function addRegistered(id: string) {
    const found = options.find((o) => o.id === id);
    if (!found || chosenNames.has(found.name.trim().toLowerCase())) return;
    setEntries((prev) => [
      ...prev,
      { ref_id: found.id, type: participantType, name: found.name, color: found.color },
    ]);
  }

  function addGuest() {
    const name = guest.trim();
    if (!name || chosenNames.has(name.toLowerCase())) return;
    setEntries((prev) => [...prev, { ref_id: null, type: participantType, name }]);
    setGuest("");
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= entries.length) return;
    const copy = [...entries];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setEntries(copy);
  }

  function handleSave() {
    setFeedback({});
    startTransition(async () => {
      const payload = entries.map((entry, idx) => ({
        ...entry,
        seed: idx + 1,
      }));
      const res = await saveParticipants(tournamentId, payload);
      setFeedback(res);
    });
  }

  return (
    <div className="space-y-4">
      <div className="card overflow-hidden">
        {entries.length === 0 ? (
          <p className="p-6 text-sm text-muted">No participants entered yet.</p>
        ) : (
          entries.map((participant, index) => (
            <div
              key={participant.pid ?? `${participant.ref_id ?? "guest"}-${participant.name}`}
              className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0"
            >
              <span className="font-mono text-sm text-muted">{String(index + 1).padStart(2, "0")}</span>
              <span
                className="h-6 w-1.5 rounded-full"
                style={{ backgroundColor: participant.color ?? "var(--line)" }}
              />
              <span className="flex-1 font-medium">{participant.name}</span>
              <span className="board-head">{participant.type}</span>
              {editable ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="btn btn-ghost px-2 py-1 text-xs"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    title="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost px-2 py-1 text-xs"
                    disabled={index === entries.length - 1}
                    onClick={() => move(index, 1)}
                    title="Move down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger px-2 py-1 text-xs"
                    onClick={() => setEntries((prev) => prev.filter((_, i) => i !== index))}
                  >
                    Remove
                  </button>
                </div>
              ) : participant.seed ? (
                <span className="font-mono text-sm text-muted">Seed {participant.seed}</span>
              ) : null}
            </div>
          ))
        )}
      </div>

      {editable ? (
        <div className="card space-y-4 p-4">
          <p className="eyebrow">Edit draft line-up</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              className="field"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  addRegistered(e.target.value);
                  e.target.value = "";
                }
              }}
            >
              <option value="">Add registered {participantType}…</option>
              {options
                .filter((o) => !chosenNames.has(o.name.trim().toLowerCase()))
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
            </select>

            <div className="flex gap-2">
              <input
                className="field"
                value={guest}
                placeholder={`Add guest ${participantType}`}
                onChange={(e) => setGuest(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addGuest();
                  }
                }}
              />
              <button type="button" className="btn btn-ghost" onClick={addGuest}>
                Add
              </button>
            </div>
          </div>

          {feedback.error ? (
            <p className="rounded-md border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-sm text-rose-300">
              {feedback.error}
            </p>
          ) : null}
          {feedback.message ? (
            <p className="rounded-md border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-sm text-emerald-300">
              {feedback.message}
            </p>
          ) : null}

          <div className="flex justify-end">
            <button
              type="button"
              className="btn btn-primary"
              disabled={pending || entries.length < 2}
              onClick={handleSave}
            >
              {pending ? "Saving…" : "Save line-up"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
