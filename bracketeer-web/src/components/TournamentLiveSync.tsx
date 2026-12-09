"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { ToastContainer, useToast } from "@/components/Toast";

export function resolveWsBase(): string {
  if (process.env.NEXT_PUBLIC_WS_BASE) {
    return process.env.NEXT_PUBLIC_WS_BASE.replace(/\/+$/, "");
  }
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (apiUrl && /^https?:\/\//.test(apiUrl)) {
    return apiUrl.replace(/^http/, "ws").replace(/\/+$/, "");
  }
  return "ws://localhost:8000/api/v1";
}

export function TournamentLiveSync({ tournamentId }: { tournamentId: string }) {
  const router = useRouter();
  const { toasts, addToast, removeToast } = useToast();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const wsUrl = resolveWsBase();
    const socket = new WebSocket(`${wsUrl}/ws/tournaments/${tournamentId}`);

    socket.onopen = () => setConnected(true);
    socket.onclose = () => setConnected(false);

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        window.dispatchEvent(new CustomEvent("bracketeer:ws", { detail: data }));

        if (data.event === "match_updated" && data.match) {
          const home = data.match.home?.name ?? "TBD";
          const away = data.match.away?.name ?? "TBD";
          if (data.match.status === "live") {
            addToast(`Live score: ${home} vs ${away}`, "info");
          } else if (data.match.status === "completed" || data.match.status === "walkover") {
            addToast(`Result in: ${home} vs ${away}`, "success");
          }
          router.refresh();
        } else if (data.event === "match_created") {
          addToast("New fixture added", "info");
          router.refresh();
        } else if (data.event === "match_deleted") {
          addToast("Fixture removed", "warning");
          router.refresh();
        } else if (data.event === "fixtures_updated") {
          addToast("Fixtures updated", "info");
          router.refresh();
        }
      } catch {
        // Ignore unparseable frames
      }
    };

    const ping = window.setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send("ping");
      }
    }, 30000);

    return () => {
      window.clearInterval(ping);
      socket.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tournamentId]);

  return (
    <>
      <span className="sr-only" data-ws-connected={connected} />
      <ToastContainer messages={toasts} onDismiss={removeToast} />
    </>
  );
}
