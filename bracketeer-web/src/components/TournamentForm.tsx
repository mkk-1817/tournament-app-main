"use client";

import { useActionState, useMemo, useState } from "react";

import { createTournament, type FormState } from "@/lib/actions";
import type { Participant, Sport, Team, TournamentFormat, User } from "@/lib/types";
import { FORMAT_BLURBS, FORMAT_LABELS } from "@/lib/ui";

const FORMATS = Object.keys(FORMAT_LABELS) as TournamentFormat[];

export function TournamentForm({
  sports,
  teams,
  players,
}: {
  sports: Sport[];
  teams: Team[];
  players: User[];
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createTournament, {});
  const [sportKey, setSportKey] = useState(sports[0]?.key ?? "");
  const [format, setFormat] = useState<TournamentFormat>(sports[0]?.default_format ?? "round_robin");
  const [teamSize, setTeamSize] = useState<number>(sports[0]?.team_size ?? 1);
  const [entryType, setEntryType] = useState<"team" | "player">("team");
  const [entries, setEntries] = useState<Participant[]>([]);
  const [guest, setGuest] = useState("");

  const sport = sports.find((item) => item.key === sportKey);
  const options = useMemo(() => {
    if (entryType === "team") {
      return teams
        .filter((team) => team.sport_key === sportKey)
        .map((team) => ({ id: team.id, name: team.name }));
    }
    return players.map((player) => ({ id: player.id, name: player.name }));
  }, [entryType, players, sportKey, teams]);

  const chosen = new Set(entries.map((entry) => entry.ref_id ?? entry.name));
  const chosenNames = new Set(entries.map((entry) => entry.name.trim().toLowerCase()));

  function toggle(id: string, name: string) {
    setEntries((current) => {
      if (current.some((entry) => entry.ref_id === id)) {
        return current.filter((entry) => entry.ref_id !== id);
      }
      if (current.some((entry) => entry.name.trim().toLowerCase() === name.trim().toLowerCase())) {
        return current;
      }
      return [...current, { ref_id: id, type: entryType, name }];
    });
  }

  function addGuest() {
    const name = guest.trim();
    if (!name || chosenNames.has(name.toLowerCase())) return;
    setEntries((current) => [...current, { ref_id: null, type: entryType, name }]);
    setGuest("");
  }

  function changeSport(key: string) {
    setSportKey(key);
    setEntries([]);
    const next = sports.find((item) => item.key === key);
    if (next) {
      setFormat(next.default_format);
      setTeamSize(next.team_size ?? 1);
    }
  }

  const needsGroups = format === "groups_knockout";
  const needsLegs = format === "round_robin" || format === "groups_knockout";
  const needsSwiss = format === "swiss";
  const needsThird = format === "single_elimination" || format === "groups_knockout";

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <input type="hidden" name="participants" value={JSON.stringify(entries)} />
      <input type="hidden" name="participant_type" value={entryType} />
      <input type="hidden" name="sport_key" value={sportKey} />
      <input type="hidden" name="format" value={format} />

      <div className="space-y-6">
        <section className="card p-5">
          <p className="eyebrow">The basics</p>
          <div className="mt-3 space-y-4">
            <label className="block">
              <span className="label">Name</span>
              <input name="name" required minLength={3} className="field" placeholder="Friday Night Foosball" />
            </label>

            <label className="block">
              <span className="label">Sport</span>
              {sports.length === 0 ? (
                <p className="rounded-md border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-sm text-amber-200">
                  No sports loaded. Ensure the API and database are seeded.
                </p>
              ) : (
                <select className="field" value={sportKey} onChange={(event) => changeSport(event.target.value)}>
                  {sports.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.icon ? `${item.icon} ` : ""}
                      {item.name}
                    </option>
                  ))}
                </select>
              )}
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">Starts</span>
                <input type="datetime-local" name="starts_at" className="field" />
              </label>
              <label className="block">
                <span className="label">Where</span>
                <input name="venue" className="field" placeholder="Break room table" />
              </label>
            </div>

            <label className="block">
              <span className="label">Description</span>
              <textarea name="description" rows={2} className="field" placeholder="Six pairs, home and away." />
            </label>
          </div>
        </section>

        <section className="card p-5">
          <p className="eyebrow">Format</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {FORMATS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setFormat(option)}
                className="rounded-md border p-3 text-left transition"
                style={{
                  borderColor: format === option ? "var(--mark)" : "var(--line)",
                  backgroundColor: format === option ? "rgba(99, 102, 241, 0.16)" : "var(--surface)",
                }}
              >
                <span className="block text-sm font-semibold">{FORMAT_LABELS[option]}</span>
                <span className="mt-0.5 block text-xs text-muted">{FORMAT_BLURBS[option]}</span>
              </button>
            ))}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {needsLegs ? (
              <label className="block">
                <span className="label">Times each pair meets</span>
                <input type="number" name="legs" min={1} max={4} defaultValue={1} className="field" />
              </label>
            ) : null}
            {needsGroups ? (
              <>
                <label className="block">
                  <span className="label">Groups</span>
                  <input type="number" name="groups_count" min={1} max={16} defaultValue={2} className="field" />
                </label>
                <label className="block">
                  <span className="label">Qualify per group</span>
                  <input type="number" name="advance_per_group" min={1} max={8} defaultValue={2} className="field" />
                </label>
                <label className="block">
                  <span className="label">Knockout bracket</span>
                  <select name="knockout_format" className="field" defaultValue="single_elimination">
                    <option value="single_elimination">Single elimination</option>
                    <option value="double_elimination">Double elimination</option>
                  </select>
                </label>
              </>
            ) : null}
            {needsSwiss ? (
              <label className="block">
                <span className="label">Swiss rounds</span>
                <input type="number" name="swiss_rounds" min={1} max={20} defaultValue={5} className="field" />
              </label>
            ) : null}
            <label className="block">
              <span className="label">Team size (players per side)</span>
              <input
                type="number"
                name="team_size"
                min={1}
                max={100}
                value={teamSize}
                onChange={(event) => setTeamSize(Number(event.target.value) || 1)}
                className="field"
              />
            </label>
            <label className="block">
              <span className="label">Draw order</span>
              <select name="seeding" className="field" defaultValue="as_entered">
                <option value="as_entered">Keep my order</option>
                <option value="seeded">By seed, strongest apart</option>
                <option value="random">Random draw</option>
              </select>
            </label>
            <label className="block">
              <span className="label">Courts or tables</span>
              <input type="number" name="courts" min={1} max={32} defaultValue={1} className="field" />
            </label>
            <label className="block">
              <span className="label">Minutes per match</span>
              <input type="number" name="match_minutes" min={5} max={480} defaultValue={30} className="field" />
            </label>
            {sport?.scoring.mode === "sets" ? (
              <label className="block">
                <span className="label">Best of</span>
                <input
                  type="number"
                  name="best_of"
                  min={1}
                  max={9}
                  defaultValue={(sport.scoring.sets_to_win ?? 2) * 2 - 1}
                  className="field"
                />
              </label>
            ) : null}
            {needsThird ? (
              <label className="mt-6 flex items-center gap-2 text-sm">
                <input type="checkbox" name="third_place_match" className="h-4 w-4" />
                Play for third place
              </label>
            ) : null}
          </div>
        </section>
      </div>

      <section className="card h-fit p-5">
        <div className="flex items-center justify-between">
          <p className="eyebrow">Who is entered</p>
          <div className="flex gap-1">
            {(["team", "player"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  setEntryType(option);
                  setEntries([]);
                }}
                className="rounded-md border px-2.5 py-1 text-xs font-semibold capitalize"
                style={{
                  borderColor: entryType === option ? "var(--mark)" : "var(--line)",
                  color: entryType === option ? "var(--mark)" : "var(--muted)",
                }}
              >
                {option}s
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 max-h-64 space-y-1 overflow-y-auto pr-1">
          {options.length === 0 ? (
            <p className="py-6 text-sm text-muted">
              No {entryType}s for this sport yet. Add a guest entry below, or create teams first.
            </p>
          ) : (
            options.map((option) => (
              <label
                key={option.id}
                className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-slate-800/50"
              >
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={chosen.has(option.id)}
                  onChange={() => toggle(option.id, option.name)}
                />
                {option.name}
              </label>
            ))
          )}
        </div>

        <div className="mt-3 flex gap-2">
          <input
            className="field"
            value={guest}
            placeholder={`Add a ${entryType} by name`}
            onChange={(event) => setGuest(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addGuest();
              }
            }}
          />
          <button type="button" className="btn btn-ghost" onClick={addGuest}>
            Add
          </button>
        </div>

        <div className="mt-4 border-t border-line pt-3">
          <p className="board-head">Draw order · {entries.length} entered</p>
          <ol className="mt-2 space-y-1">
            {entries.map((entry, index) => (
              <li key={entry.ref_id ?? entry.name} className="flex items-center gap-2 text-sm">
                <span className="font-mono text-xs text-muted">{String(index + 1).padStart(2, "0")}</span>
                <span className="flex-1 truncate">{entry.name}</span>
                <button
                  type="button"
                  className="text-xs text-muted hover:text-ink"
                  onClick={() =>
                    setEntries((current) => current.filter((item) => item !== entry))
                  }
                >
                  Remove
                </button>
              </li>
            ))}
            {entries.length === 0 ? <li className="text-sm text-muted">Nobody yet.</li> : null}
          </ol>
        </div>

        {state.error ? (
          <p className="mt-4 rounded-md border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-sm text-rose-300">
            {state.error}
          </p>
        ) : null}

        <button
          type="submit"
          className="btn btn-primary mt-4 w-full"
          disabled={pending || entries.length < 2 || !sportKey}
        >
          {pending ? "Creating…" : "Create tournament"}
        </button>
        <p className="mt-2 text-center text-xs text-muted">
          It starts as a draft. You make the draw on the next screen.
        </p>
      </section>
    </form>
  );
}
