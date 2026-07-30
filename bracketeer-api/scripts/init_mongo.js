/*
 * Bracketeer - MongoDB bootstrap
 *
 *   mongosh "mongodb://localhost:27017/bracketeer" scripts/init_mongo.js
 *
 * Docker Compose mounts this file into /docker-entrypoint-initdb.d, so a fresh
 * `docker compose up` runs it automatically. It is idempotent: re-running only
 * updates validators, indexes and the sports catalogue.
 */

const DB_NAME = (typeof process !== "undefined" && process.env && process.env.MONGODB_DB) || "bracketeer";
const target = db.getSiblingDB(DB_NAME);

function ensureCollection(name, validator) {
  const exists = target.getCollectionNames().indexOf(name) !== -1;
  if (exists) {
    target.runCommand({ collMod: name, validator: validator, validationLevel: "moderate" });
  } else {
    target.createCollection(name, { validator: validator, validationLevel: "moderate" });
  }
  print("collection ready: " + name);
}

// --- users ----------------------------------------------------------------
ensureCollection("users", {
  $jsonSchema: {
    bsonType: "object",
    required: ["name", "email", "password_hash", "role"],
    properties: {
      name: { bsonType: "string", minLength: 2 },
      email: { bsonType: "string", pattern: "^.+@.+\\..+$" },
      handle: { bsonType: ["string", "null"] },
      password_hash: { bsonType: "string" },
      role: { enum: ["admin", "organizer", "player"] },
      avatar_color: { bsonType: ["string", "null"] },
      created_at: { bsonType: ["date", "null"] }
    }
  }
});

// --- sports ---------------------------------------------------------------
ensureCollection("sports", {
  $jsonSchema: {
    bsonType: "object",
    required: ["key", "name", "scoring"],
    properties: {
      key: { bsonType: "string" },
      name: { bsonType: "string" },
      icon: { bsonType: ["string", "null"] },
      team_size: { bsonType: "int" },
      default_format: { bsonType: "string" },
      scoring: {
        bsonType: "object",
        required: ["unit", "mode"],
        properties: {
          unit: { bsonType: "string" },
          mode: { enum: ["single", "sets"] },
          sets_to_win: { bsonType: ["int", "null"] },
          target_score: { bsonType: ["int", "null"] },
          allow_draw: { bsonType: "bool" },
          points_win: { bsonType: "int" },
          points_draw: { bsonType: "int" },
          points_loss: { bsonType: "int" },
          tiebreakers: { bsonType: "array", items: { bsonType: "string" } }
        }
      }
    }
  }
});

// --- teams ----------------------------------------------------------------
ensureCollection("teams", {
  $jsonSchema: {
    bsonType: "object",
    required: ["name", "slug", "sport_key"],
    properties: {
      name: { bsonType: "string", minLength: 2 },
      slug: { bsonType: "string" },
      sport_key: { bsonType: "string" },
      captain_id: { bsonType: ["string", "null"] },
      member_ids: { bsonType: "array", items: { bsonType: "string" } },
      color: { bsonType: ["string", "null"] },
      home_venue: { bsonType: ["string", "null"] },
      created_by: { bsonType: ["string", "null"] },
      created_at: { bsonType: ["date", "null"] }
    }
  }
});

// --- tournaments ----------------------------------------------------------
ensureCollection("tournaments", {
  $jsonSchema: {
    bsonType: "object",
    required: ["name", "slug", "sport_key", "format", "status", "participants"],
    properties: {
      name: { bsonType: "string", minLength: 3 },
      slug: { bsonType: "string" },
      sport_key: { bsonType: "string" },
      format: {
        enum: ["round_robin", "single_elimination", "double_elimination", "swiss", "groups_knockout", "ladder"]
      },
      participant_type: { enum: ["team", "player"] },
      status: { enum: ["draft", "ready", "in_progress", "completed", "cancelled"] },
      venue: { bsonType: ["string", "null"] },
      starts_at: { bsonType: ["date", "null"] },
      config: { bsonType: "object" },
      participants: {
        bsonType: "array",
        items: {
          bsonType: "object",
          required: ["name"],
          properties: {
            pid: { bsonType: "string" },
            ref_id: { bsonType: ["string", "null"] },
            type: { enum: ["team", "player"] },
            name: { bsonType: "string" },
            seed: { bsonType: ["int", "null"] },
            color: { bsonType: ["string", "null"] }
          }
        }
      }
    }
  }
});

// --- matches --------------------------------------------------------------
ensureCollection("matches", {
  $jsonSchema: {
    bsonType: "object",
    required: ["tournament_id", "stage", "round", "slot", "status", "home", "away"],
    properties: {
      tournament_id: { bsonType: "objectId" },
      stage: { enum: ["group", "league", "main", "losers", "grand_final", "third_place"] },
      group: { bsonType: ["string", "null"] },
      round: { bsonType: "int" },
      round_name: { bsonType: "string" },
      slot: { bsonType: "int" },
      status: { enum: ["pending", "scheduled", "live", "completed", "walkover", "bye"] },
      home_score: { bsonType: ["int", "null"] },
      away_score: { bsonType: ["int", "null"] },
      sets: { bsonType: "array" },
      winner_id: { bsonType: ["string", "null"] },
      loser_id: { bsonType: ["string", "null"] },
      is_draw: { bsonType: "bool" },
      court: { bsonType: ["string", "null"] },
      scheduled_at: { bsonType: ["date", "null"] },
      completed_at: { bsonType: ["date", "null"] },
      next_match_id: { bsonType: ["objectId", "null"] },
      next_slot: { bsonType: ["string", "null"] },
      loser_next_match_id: { bsonType: ["objectId", "null"] },
      loser_next_slot: { bsonType: ["string", "null"] }
    }
  }
});

// --- indexes --------------------------------------------------------------
target.users.createIndex({ email: 1 }, { unique: true });
target.users.createIndex({ handle: 1 }, { unique: true, sparse: true });
target.sports.createIndex({ key: 1 }, { unique: true });
target.teams.createIndex({ slug: 1 }, { unique: true });
target.teams.createIndex({ sport_key: 1 });
target.teams.createIndex({ member_ids: 1 });
target.tournaments.createIndex({ slug: 1 }, { unique: true });
target.tournaments.createIndex({ sport_key: 1, status: 1 });
target.tournaments.createIndex({ created_by: 1 });
target.matches.createIndex({ tournament_id: 1, stage: 1, round: 1, slot: 1 });
target.matches.createIndex({ tournament_id: 1, status: 1 });
target.matches.createIndex({ scheduled_at: 1 });
print("indexes ready");

// --- sports catalogue -----------------------------------------------------
const sports = [
  { key: "foosball", name: "Foosball", icon: "\u26bd", team_size: 2, default_format: "round_robin",
    scoring: { unit: "goals", mode: "single", target_score: 10, allow_draw: false, points_win: 3, points_draw: 1, points_loss: 0, tiebreakers: ["points", "diff", "scored", "wins"] } },
  { key: "cricket", name: "Cricket", icon: "\ud83c\udfcf", team_size: 11, default_format: "groups_knockout",
    scoring: { unit: "runs", mode: "single", allow_draw: true, points_win: 2, points_draw: 1, points_loss: 0, tiebreakers: ["points", "diff", "scored", "wins"] } },
  { key: "pickleball", name: "Pickleball", icon: "\ud83c\udfd3", team_size: 2, default_format: "single_elimination",
    scoring: { unit: "points", mode: "sets", sets_to_win: 2, target_score: 11, allow_draw: false, points_win: 3, points_draw: 0, points_loss: 0, tiebreakers: ["points", "diff", "scored", "wins"] } },
  { key: "badminton", name: "Badminton", icon: "\ud83c\udff8", team_size: 2, default_format: "single_elimination",
    scoring: { unit: "points", mode: "sets", sets_to_win: 2, target_score: 21, allow_draw: false, points_win: 3, points_draw: 0, points_loss: 0, tiebreakers: ["points", "diff", "scored", "wins"] } },
  { key: "table_tennis", name: "Table tennis", icon: "\ud83c\udfd3", team_size: 1, default_format: "swiss",
    scoring: { unit: "points", mode: "sets", sets_to_win: 3, target_score: 11, allow_draw: false, points_win: 3, points_draw: 0, points_loss: 0, tiebreakers: ["points", "diff", "scored", "wins"] } },
  { key: "tennis", name: "Tennis", icon: "\ud83c\udfbe", team_size: 1, default_format: "single_elimination",
    scoring: { unit: "games", mode: "sets", sets_to_win: 2, target_score: 6, allow_draw: false, points_win: 3, points_draw: 0, points_loss: 0, tiebreakers: ["points", "diff", "scored", "wins"] } },
  { key: "football", name: "Football", icon: "\u26bd", team_size: 5, default_format: "groups_knockout",
    scoring: { unit: "goals", mode: "single", allow_draw: true, points_win: 3, points_draw: 1, points_loss: 0, tiebreakers: ["points", "diff", "scored", "wins"] } },
  { key: "basketball", name: "Basketball", icon: "\ud83c\udfc0", team_size: 5, default_format: "round_robin",
    scoring: { unit: "points", mode: "single", allow_draw: false, points_win: 2, points_draw: 0, points_loss: 1, tiebreakers: ["points", "diff", "scored", "wins"] } },
  { key: "volleyball", name: "Volleyball", icon: "\ud83c\udfd0", team_size: 6, default_format: "round_robin",
    scoring: { unit: "points", mode: "sets", sets_to_win: 3, target_score: 25, allow_draw: false, points_win: 3, points_draw: 0, points_loss: 0, tiebreakers: ["points", "diff", "scored", "wins"] } },
  { key: "chess", name: "Chess", icon: "\u265f\ufe0f", team_size: 1, default_format: "swiss",
    scoring: { unit: "points", mode: "single", allow_draw: true, points_win: 2, points_draw: 1, points_loss: 0, tiebreakers: ["points", "wins", "diff"] } },
  { key: "carrom", name: "Carrom", icon: "\ud83d\udd34", team_size: 2, default_format: "double_elimination",
    scoring: { unit: "points", mode: "sets", sets_to_win: 2, target_score: 25, allow_draw: false, points_win: 3, points_draw: 0, points_loss: 0, tiebreakers: ["points", "diff", "scored", "wins"] } },
  { key: "esports", name: "Esports", icon: "\ud83c\udfae", team_size: 5, default_format: "double_elimination",
    scoring: { unit: "maps", mode: "sets", sets_to_win: 2, allow_draw: false, points_win: 3, points_draw: 0, points_loss: 0, tiebreakers: ["points", "diff", "scored", "wins"] } }
];

sports.forEach(function (sport) {
  target.sports.updateOne({ key: sport.key }, { $set: sport }, { upsert: true });
});
print("sports catalogue: " + target.sports.countDocuments({}) + " entries");
print("Bracketeer database '" + DB_NAME + "' is ready.");
