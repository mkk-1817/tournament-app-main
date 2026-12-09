export type Role = "admin" | "organizer" | "player";

export type User = {
  id: string;
  name: string;
  email: string;
  handle?: string | null;
  role: Role;
  avatar_color?: string | null;
};

export type ScoringProfile = {
  unit: string;
  mode: "single" | "sets";
  sets_to_win?: number | null;
  target_score?: number | null;
  allow_draw: boolean;
  points_win: number;
  points_draw: number;
  points_loss: number;
  tiebreakers: string[];
};

export type Sport = {
  id: string;
  key: string;
  name: string;
  icon?: string | null;
  team_size: number;
  default_format: TournamentFormat;
  scoring: ScoringProfile;
};

export type Team = {
  id: string;
  name: string;
  slug: string;
  sport_key: string;
  captain_id?: string | null;
  member_ids: string[];
  color?: string | null;
  home_venue?: string | null;
  created_by?: string | null;
};

export type TournamentFormat =
  | "round_robin"
  | "single_elimination"
  | "double_elimination"
  | "swiss"
  | "groups_knockout"
  | "ladder";

export type TournamentStatus = "draft" | "ready" | "in_progress" | "completed" | "cancelled";

export type Participant = {
  pid?: string;
  ref_id?: string | null;
  type: "team" | "player";
  name: string;
  seed?: number | null;
  color?: string | null;
};

export type TournamentConfig = {
  legs: number;
  groups_count: number;
  advance_per_group: number;
  knockout_format: TournamentFormat;
  swiss_rounds: number;
  third_place_match: boolean;
  best_of: number;
  seeding: "as_entered" | "random" | "seeded";
  team_size?: number | null;
  points_win?: number | null;
  points_draw?: number | null;
  points_loss?: number | null;
  courts: number;
  match_minutes: number;
};

export type Tournament = {
  id: string;
  name: string;
  slug: string;
  sport_key: string;
  format: TournamentFormat;
  participant_type: "team" | "player";
  status: TournamentStatus;
  description?: string | null;
  venue?: string | null;
  starts_at?: string | null;
  config: TournamentConfig;
  participants: Participant[];
  created_by?: string | null;
  created_at?: string | null;
};

export type MatchStatus = "pending" | "scheduled" | "live" | "completed" | "walkover" | "bye";

export type Side = {
  participant_id?: string | null;
  name?: string | null;
  source?: string | null;
  seed?: number | null;
};

export type Match = {
  id: string;
  tournament_id: string;
  stage: "group" | "league" | "main" | "losers" | "grand_final" | "third_place";
  group?: string | null;
  round: number;
  round_name: string;
  slot: number;
  home: Side;
  away: Side;
  status: MatchStatus;
  home_score?: number | null;
  away_score?: number | null;
  sets: { home: number; away: number }[];
  winner_id?: string | null;
  loser_id?: string | null;
  is_draw: boolean;
  detail: Record<string, unknown>;
  court?: string | null;
  scheduled_at?: string | null;
  completed_at?: string | null;
  next_match_id?: string | null;
  next_slot?: string | null;
  loser_next_match_id?: string | null;
  loser_next_slot?: string | null;
};

export type StandingRow = {
  participant_id: string;
  name: string;
  group?: string | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  scored: number;
  conceded: number;
  diff: number;
  points: number;
  form: string[];
  rank: number;
};
