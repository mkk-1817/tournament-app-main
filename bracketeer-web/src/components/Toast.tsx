"use client";

import { useState } from "react";

export type ToastMessage = {
  id: string;
  type: "success" | "info" | "warning";
  text: string;
};

export function ToastContainer({ messages, onDismiss }: { messages: ToastMessage[]; onDismiss: (id: string) => void }) {
  if (messages.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {messages.map((m) => (
        <div
          key={m.id}
          className={`pointer-events-auto flex items-center justify-between p-3 rounded-lg shadow-lg text-sm transition-all duration-300 ${
            m.type === "success"
              ? "bg-emerald-900/90 text-emerald-100 border border-emerald-700"
              : m.type === "warning"
                ? "bg-amber-900/90 text-amber-100 border border-amber-700"
                : "bg-slate-900/90 text-slate-100 border border-slate-700"
          }`}
        >
          <span>{m.text}</span>
          <button
            onClick={() => onDismiss(m.id)}
            className="ml-3 text-xs opacity-70 hover:opacity-100 px-1 py-0.5 rounded"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

export function useToast() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = (text: string, type: "success" | "info" | "warning" = "info") => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return { toasts, addToast, removeToast };
}
