"use client";

import { useState, useRef, useEffect } from "react";
import type { Match } from "@/lib/types";
import { statusRule } from "@/lib/ui";

const STAGE_TITLES: Record<string, string> = {
  main: "Knockout Bracket",
  losers: "Losers Bracket",
  grand_final: "Grand Final",
  third_place: "Third Place Playoff",
};

function BracketCard({ match, action }: { match: Match; action?: React.ReactNode }) {
  const decided = match.status === "completed" || match.status === "walkover";
  const isLive = match.status === "live";

  return (
    <div
      className={`card w-64 shrink-0 transition-all duration-200 ${
        isLive ? "ring-2 ring-emerald-500 shadow-lg shadow-emerald-500/20" : ""
      }`}
      style={{ borderLeft: `4px solid ${statusRule(match.status)}` }}
    >
      <div className="board-head flex items-center justify-between border-b border-line px-3 py-1.5 text-xs">
        <span className="truncate font-medium">
          {match.round_name} · Slot {match.slot}
        </span>
        {isLive && (
          <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-400 uppercase tracking-wider">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            LIVE
          </span>
        )}
      </div>
      {(["home", "away"] as const).map((slot) => {
        const side = match[slot];
        const won = decided && match.winner_id === side.participant_id;
        const score = slot === "home" ? match.home_score : match.away_score;
        return (
          <div
            key={slot}
            className={`flex items-center justify-between gap-2 border-b border-line px-3 py-2 last:border-0 ${
              won ? "bg-emerald-950/20" : ""
            }`}
          >
            <span className={`truncate text-sm ${won ? "font-bold text-emerald-300" : ""}`}>
              {side.name ?? <span className="italic text-muted">{side.source ?? "To be decided"}</span>}
            </span>
            <span
              className={`strip-score px-2 py-0.5 rounded text-xs font-mono font-semibold ${
                won ? "bg-emerald-500/20 text-emerald-300" : "bg-neutral-800 text-neutral-300"
              }`}
            >
              {score ?? "–"}
            </span>
          </div>
        );
      })}
      {action ? <div className="px-3 py-2 border-t border-line/50">{action}</div> : null}
    </div>
  );
}

export function BracketBoard({
  matches,
  actions,
  tournamentId,
}: {
  matches: Match[];
  actions?: Record<string, React.ReactNode>;
  tournamentId?: string;
}) {
  const [zoom, setZoom] = useState(1);
  const [liveMatches, setLiveMatches] = useState<Match[]>(matches);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLiveMatches(matches);
  }, [matches]);

  // Connect to WebSocket if tournamentId is provided
  useEffect(() => {
    if (!tournamentId) return;

    const wsUrl =
      process.env.NEXT_PUBLIC_WS_BASE ||
      (typeof window !== "undefined"
        ? `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/api/v1`
        : "ws://localhost:8000/api/v1");

    const socket = new WebSocket(`${wsUrl}/ws/tournaments/${tournamentId}`);

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.event === "match_updated" && data.match) {
          setLiveMatches((prev) =>
            prev.map((m) => (m.id === data.match.id ? { ...m, ...data.match } : m))
          );
        }
      } catch {
        // Ignore unparseable WebSocket frames
      }
    };

    return () => {
      socket.close();
    };
  }, [tournamentId]);

  const handleZoomIn = () => setZoom((z) => Math.min(z + 0.15, 1.6));
  const handleZoomOut = () => setZoom((z) => Math.max(z - 0.15, 0.6));
  const handleResetZoom = () => setZoom(1);

  const stages = ["main", "losers", "grand_final", "third_place"].filter((stage) =>
    liveMatches.some((match) => match.stage === stage)
  );

  return (
    <div className="relative w-full rounded-xl border border-line bg-neutral-950/40 p-4 backdrop-blur-sm">
      {/* Pan & Zoom Toolbar */}
      <div className="sticky top-2 z-20 mb-4 flex items-center justify-between rounded-lg border border-line bg-neutral-900/90 px-3 py-1.5 shadow-md">
        <div className="flex items-center gap-2 text-xs text-muted font-medium">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
          <span>Live Interactive Viewport</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleZoomOut}
            className="px-2.5 py-1 text-xs font-bold rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 transition-colors"
            title="Zoom Out"
          >
            −
          </button>
          <span className="px-2 text-xs font-mono text-neutral-400">{Math.round(zoom * 100)}%</span>
          <button
            onClick={handleZoomIn}
            className="px-2.5 py-1 text-xs font-bold rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 transition-colors"
            title="Zoom In"
          >
            +
          </button>
          <button
            onClick={handleResetZoom}
            className="ml-2 px-2.5 py-1 text-xs font-medium rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 transition-colors"
            title="Reset View"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Interactive Bracket Grid Container */}
      <div
        ref={containerRef}
        className="overflow-x-auto pb-4 transition-transform duration-200 origin-top-left"
        style={{ transform: `scale(${zoom})`, transformOrigin: "0 0" }}
      >
        <div className="space-y-8 min-w-max">
          {stages.map((stage) => {
            const inStage = liveMatches.filter((match) => match.stage === stage);
            const rounds = Array.from(new Set(inStage.map((match) => match.round))).sort((a, b) => a - b);
            return (
              <section key={stage}>
                <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-neutral-400">
                  {STAGE_TITLES[stage] ?? stage}
                </h3>
                <div className="flex gap-6 overflow-x-auto pb-2">
                  {rounds.map((round) => (
                    <div key={round} className="flex flex-col gap-4">
                      <p className="eyebrow text-xs font-semibold text-neutral-400 uppercase tracking-wider border-b border-line/60 pb-1">
                        {inStage.find((match) => match.round === round)?.round_name ?? `Round ${round}`}
                      </p>
                      {inStage
                        .filter((match) => match.round === round)
                        .map((match) => (
                          <BracketCard key={match.id} match={match} action={actions?.[match.id]} />
                        ))}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
