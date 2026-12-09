"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Match } from "@/lib/types";
import { statusRule } from "@/lib/ui";

const STAGE_TITLES: Record<string, string> = {
  main: "Knockout Bracket",
  losers: "Losers Bracket",
  grand_final: "Grand Final",
  third_place: "Third Place Playoff",
};

type ConnectorLine = {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: "winner" | "loser";
};

function BracketCard({
  match,
  action,
  cardRef,
}: {
  match: Match;
  action?: React.ReactNode;
  cardRef?: (el: HTMLDivElement | null) => void;
}) {
  const decided = match.status === "completed" || match.status === "walkover";
  const isLive = match.status === "live";

  return (
    <div
      ref={cardRef}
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
}: {
  matches: Match[];
  actions?: Record<string, React.ReactNode>;
  tournamentId?: string;
}) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [liveMatches, setLiveMatches] = useState<Match[]>(matches);
  const [lines, setLines] = useState<ConnectorLine[]>([]);

  const dragStart = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    setLiveMatches(matches);
  }, [matches]);

  useEffect(() => {
    const onWs = (event: Event) => {
      const data = (event as CustomEvent).detail;
      if (!data) return;
      if (data.event === "match_updated" && data.match) {
        setLiveMatches((prev) =>
          prev.map((m) => (m.id === data.match.id ? { ...m, ...data.match } : m)),
        );
      } else if (data.event === "match_deleted" && data.match_id) {
        setLiveMatches((prev) => prev.filter((m) => m.id !== data.match_id));
      }
    };
    window.addEventListener("bracketeer:ws", onWs);
    return () => window.removeEventListener("bracketeer:ws", onWs);
  }, []);

  const recomputeLines = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const canvasRect = canvas.getBoundingClientRect();
    const nextLines: ConnectorLine[] = [];

    for (const match of liveMatches) {
      const fromEl = cardRefs.current[match.id];
      if (!fromEl) continue;
      const fromRect = fromEl.getBoundingClientRect();

      const targets: { id?: string | null; kind: "winner" | "loser" }[] = [
        { id: match.next_match_id, kind: "winner" },
        { id: match.loser_next_match_id, kind: "loser" },
      ];

      for (const target of targets) {
        if (!target.id) continue;
        const toEl = cardRefs.current[target.id];
        if (!toEl) continue;
        const toRect = toEl.getBoundingClientRect();

        // Only draw connectors moving left-to-right across rounds/stages
        if (toRect.left <= fromRect.right - 8) continue;

        nextLines.push({
          id: `${match.id}-${target.kind}-${target.id}`,
          x1: (fromRect.right - canvasRect.left) / zoom,
          y1: (fromRect.top + fromRect.height / 2 - canvasRect.top) / zoom,
          x2: (toRect.left - canvasRect.left) / zoom,
          y2: (toRect.top + toRect.height / 2 - canvasRect.top) / zoom,
          kind: target.kind,
        });
      }
    }

    setLines(nextLines);
  }, [liveMatches, zoom]);

  useLayoutEffect(() => {
    recomputeLines();
  }, [recomputeLines]);

  const handleZoomIn = () => setZoom((z) => Math.min(Number((z + 0.15).toFixed(2)), 1.6));
  const handleZoomOut = () => setZoom((z) => Math.max(Number((z - 0.15).toFixed(2)), 0.6));
  const handleResetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const onPointerDown = (event: React.MouseEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button, a, input, select, [role='dialog']")) return;
    dragStart.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
    setDragging(true);
  };

  const onPointerMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!dragStart.current) return;
    const dx = event.clientX - dragStart.current.x;
    const dy = event.clientY - dragStart.current.y;
    setPan({ x: dragStart.current.panX + dx, y: dragStart.current.panY + dy });
  };

  const endDrag = () => {
    dragStart.current = null;
    setDragging(false);
  };

  const stages = ["main", "losers", "grand_final", "third_place"].filter((stage) =>
    liveMatches.some((match) => match.stage === stage),
  );

  return (
    <div className="relative w-full rounded-xl border border-line bg-neutral-950/40 p-4 backdrop-blur-sm">
      {/* Pan & Zoom Toolbar */}
      <div className="sticky top-2 z-20 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-neutral-900/90 px-3 py-1.5 shadow-md">
        <div className="flex items-center gap-2 text-xs text-muted font-medium">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
          <span>Live Bracket · Drag to pan</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleZoomOut}
            className="px-2.5 py-1 text-xs font-bold rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 transition-colors"
            title="Zoom Out"
          >
            −
          </button>
          <span className="px-2 text-xs font-mono text-neutral-400">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={handleZoomIn}
            className="px-2.5 py-1 text-xs font-bold rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 transition-colors"
            title="Zoom In"
          >
            +
          </button>
          <button
            type="button"
            onClick={handleResetZoom}
            className="ml-2 px-2.5 py-1 text-xs font-medium rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 transition-colors"
            title="Reset View"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Interactive Bracket Viewport */}
      <div
        className={`overflow-auto pb-4 select-none ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
        onMouseDown={onPointerDown}
        onMouseMove={onPointerMove}
        onMouseUp={endDrag}
        onMouseLeave={endDrag}
      >
        <div
          ref={canvasRef}
          className="relative min-w-max transition-transform duration-75 origin-top-left"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "0 0",
          }}
        >
          <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
            {lines.map((line) => {
              const midX = (line.x1 + line.x2) / 2;
              const d = `M ${line.x1} ${line.y1} C ${midX} ${line.y1}, ${midX} ${line.y2}, ${line.x2} ${line.y2}`;
              return (
                <path
                  key={line.id}
                  d={d}
                  fill="none"
                  stroke={line.kind === "winner" ? "rgba(99, 102, 241, 0.45)" : "rgba(245, 158, 11, 0.35)"}
                  strokeWidth={2}
                  strokeDasharray={line.kind === "loser" ? "4 4" : undefined}
                />
              );
            })}
          </svg>

          <div className="relative z-10 space-y-8 min-w-max">
            {stages.map((stage) => {
              const inStage = liveMatches.filter((match) => match.stage === stage);
              const rounds = Array.from(new Set(inStage.map((match) => match.round))).sort((a, b) => a - b);
              return (
                <section key={stage}>
                  <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-neutral-400">
                    {STAGE_TITLES[stage] ?? stage}
                  </h3>
                  <div className="flex gap-10 pb-2">
                    {rounds.map((round) => (
                      <div key={round} className="flex flex-col justify-around gap-4">
                        <p className="eyebrow text-xs font-semibold text-neutral-400 uppercase tracking-wider border-b border-line/60 pb-1">
                          {inStage.find((match) => match.round === round)?.round_name ?? `Round ${round}`}
                        </p>
                        {inStage
                          .filter((match) => match.round === round)
                          .map((match) => (
                            <BracketCard
                              key={match.id}
                              match={match}
                              action={actions?.[match.id]}
                              cardRef={(el) => {
                                cardRefs.current[match.id] = el;
                              }}
                            />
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
    </div>
  );
}
