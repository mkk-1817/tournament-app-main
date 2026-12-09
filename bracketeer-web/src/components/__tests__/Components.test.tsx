import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { StandingsTable } from "../StandingsTable";
import { TournamentForm } from "../TournamentForm";
import { BracketBoard } from "../BracketBoard";
import type { Match, Sport, StandingRow } from "@/lib/types";

vi.mock("@/lib/actions", () => ({
  createTournament: vi.fn(async () => ({})),
}));

const sampleSport: Sport = {
  id: "s1",
  key: "foosball",
  name: "Foosball",
  team_size: 2,
  default_format: "round_robin",
  scoring: {
    unit: "goals",
    mode: "single",
    allow_draw: false,
    points_win: 3,
    points_draw: 1,
    points_loss: 0,
    tiebreakers: ["points", "diff", "scored", "wins"],
  },
};

describe("StandingsTable", () => {
  it("renders ranked participants and form badges", () => {
    const rows: StandingRow[] = [
      {
        participant_id: "p1",
        name: "Table Titans",
        played: 2,
        wins: 2,
        draws: 0,
        losses: 0,
        scored: 20,
        conceded: 8,
        diff: 12,
        points: 6,
        form: ["W", "W"],
        rank: 1,
      },
    ];
    render(<StandingsTable rows={rows} unit="goals" />);
    expect(screen.getByText("Table Titans")).toBeDefined();
    expect(screen.getByText("+12")).toBeDefined();
  });
});

describe("TournamentForm", () => {
  it("prevents adding duplicate participant names across teams and guests", () => {
    render(
      <TournamentForm
        sports={[sampleSport]}
        teams={[{ id: "t1", name: "Table Titans", slug: "table-titans", sport_key: "foosball", member_ids: [] }]}
        players={[]}
      />,
    );

    const checkbox = screen.getByRole("checkbox", { name: /Table Titans/i });
    fireEvent.click(checkbox);

    const guestInput = screen.getByPlaceholderText(/Add a team by name/i);
    fireEvent.change(guestInput, { target: { value: "table titans" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add$/i }));

    expect(screen.getByText(/Draw order · 1 entered/i)).toBeDefined();
  });
});

describe("BracketBoard", () => {
  it("supports zoom controls and renders match cards", () => {
    const matches: Match[] = [
      {
        id: "m1",
        tournament_id: "t1",
        stage: "main",
        round: 1,
        round_name: "Final",
        slot: 1,
        home: { participant_id: "p1", name: "Alpha" },
        away: { participant_id: "p2", name: "Beta" },
        status: "live",
        home_score: 5,
        away_score: 3,
        sets: [],
        is_draw: false,
        detail: {},
      },
    ];

    render(<BracketBoard matches={matches} />);
    expect(screen.getByText("Alpha")).toBeDefined();
    expect(screen.getByText("Beta")).toBeDefined();
    expect(screen.getByText("100%")).toBeDefined();

    fireEvent.click(screen.getByTitle("Zoom In"));
    expect(screen.getByText("115%")).toBeDefined();

    fireEvent.click(screen.getByTitle("Reset View"));
    expect(screen.getByText("100%")).toBeDefined();
  });
});
