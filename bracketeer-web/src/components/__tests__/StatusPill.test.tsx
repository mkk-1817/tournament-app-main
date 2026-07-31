import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TournamentPill, MatchPill } from "../StatusPill";

describe("StatusPill Component", () => {
  it("renders TournamentPill with in_progress status as Running", () => {
    render(<TournamentPill status="in_progress" />);
    expect(screen.getByText(/Running/i)).toBeDefined();
  });

  it("renders TournamentPill with completed status as Finished", () => {
    render(<TournamentPill status="completed" />);
    expect(screen.getByText(/Finished/i)).toBeDefined();
  });

  it("renders MatchPill with live status", () => {
    render(<MatchPill status="live" />);
    expect(screen.getByText(/Live/i)).toBeDefined();
  });

  it("renders MatchPill with scheduled status as To play", () => {
    render(<MatchPill status="scheduled" />);
    expect(screen.getByText(/To play/i)).toBeDefined();
  });
});
