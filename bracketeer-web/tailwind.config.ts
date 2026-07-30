import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "var(--ink)",
        muted: "var(--muted)",
        paper: "var(--paper)",
        surface: "var(--surface)",
        line: "var(--line)",
        mark: "var(--mark)",
        live: "var(--live)",
        loss: "var(--loss)",
        hold: "var(--hold)",
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        card: "0 1px 0 var(--line), 0 8px 24px -18px rgba(18, 23, 42, 0.5)",
      },
    },
  },
  plugins: [],
};

export default config;
