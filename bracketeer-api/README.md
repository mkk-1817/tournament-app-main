# Bracketeer API

Backend for **Bracketeer**, a tournament runner for any sport. FastAPI + MongoDB.

One engine handles foosball, cricket, pickleball, badminton, table tennis, chess and
anything else you add, because a sport is just a *scoring profile* and a tournament is
just a *format* that turns a line-up into fixtures.

- **Sports** describe how a result is read: a single number (goals, runs, points) or
  sets, whether a draw is legal, and how many table points a win is worth.
- **Formats** generate the fixtures: round robin, single elimination, double
  elimination, Swiss, groups + knockout, or a ladder you fill in by hand.
- **Participants** are teams or individual players, so the same tournament code runs
  an eight-team cricket cup and a singles badminton draw.

## Run it

```bash
cp .env.example .env
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# database: collections, validators, indexes, sports catalogue, admin login
python scripts/create_db.py --with-admin
python scripts/seed_demo.py          # optional demo season

uvicorn app.main:app --reload
```

Interactive docs at http://localhost:8000/docs. Health check at `/health`.

Everything in one command instead:

```bash
docker compose up --build
```

## Database scripts

| Script | What it does |
| --- | --- |
| `scripts/create_db.py` | Creates collections with JSON-schema validators, builds every index, upserts the sports catalogue. `--drop` wipes first, `--with-admin` adds the seed admin. |
| `scripts/init_mongo.js` | The same setup as a `mongosh` script, for people who would rather not run Python: `mongosh "mongodb://localhost:27017/bracketeer" scripts/init_mongo.js`. Docker Compose runs it automatically on a fresh volume. |
| `scripts/seed_demo.py` | A demo season: 14 accounts, 14 teams, and four tournaments played to different points so tables, brackets and results all have content. |
| `scripts/sports_catalogue.json` | The sports and their scoring profiles. Add yours here, re-run `create_db.py`. |

Seed logins are `admin@bracketeer.app` / `bracketeer123` (and every demo player uses
the same password).

## Collections

| Collection | Holds |
| --- | --- |
| `users` | Accounts and roles (`admin`, `organizer`, `player`) |
| `sports` | Sport definitions and scoring profiles |
| `teams` | Named squads with members, tied to one sport |
| `tournaments` | Settings, config and the embedded participant list |
| `matches` | Every fixture, its result, and the matches it feeds into |

Participants are embedded in the tournament with a short `pid`. Matches reference that
`pid` rather than a team or user id, so a guest entry with no account still works, and
renaming a team later never rewrites history.

Bracket links live on the match itself: `next_match_id` / `next_slot` for the winner,
`loser_next_match_id` / `loser_next_slot` for the loser (used by double elimination and
third-place play-offs). Submitting a result walks those links and seats the participant
in the next match automatically.

## API

All routes are under `/api/v1`. Send `Authorization: Bearer <token>` on anything that
writes.

```
POST   /auth/register                     create an account, returns a token
POST   /auth/login                        sign in
GET    /auth/me                           the current account

GET    /users            ?q=              search players
PATCH  /users/{id}                        edit a profile (admins can change roles)

GET    /sports                            the catalogue
POST   /sports                            add a sport (admin)
PUT    /sports/{key}                      replace a sport (admin)

GET    /teams            ?sport=&q=&member=
POST   /teams                             create a team
PATCH  /teams/{id}                        rename, recolour, swap the captain
POST   /teams/{id}/members/{userId}       add a player
DELETE /teams/{id}/members/{userId}       remove a player

GET    /tournaments      ?sport=&status=&q=
POST   /tournaments                       create, in draft
GET    /tournaments/{idOrSlug}
PATCH  /tournaments/{id}                  edit settings
PUT    /tournaments/{id}/participants     set the line-up (draft only)
POST   /tournaments/{id}/fixtures         generate the draw and start
DELETE /tournaments/{id}/fixtures         reset back to draft
GET    /tournaments/{id}/matches ?stage=&status=
GET    /tournaments/{id}/standings        league table, grouped when relevant
POST   /tournaments/{id}/rounds           pair the next Swiss round
POST   /tournaments/{id}/promote          send group qualifiers into the knockout

GET    /matches          ?tournament=&participant=&status=
POST   /matches                           add a one-off fixture (ladder, friendly)
POST   /matches/{id}/score                submit a result
PATCH  /matches/{id}                      set the time or court
```

## Formats

| Format | Fixtures | Notes |
| --- | --- | --- |
| `round_robin` | Everyone plays everyone | `legs: 2` for home and away; odd fields get a rotating bye |
| `single_elimination` | Knockout | Seeded draw, byes to the top seeds, optional third-place match |
| `double_elimination` | Winners + losers brackets | Two losses and you are out; rounds are numbered in playing order |
| `swiss` | Fixed rounds, paired on score | Round one up front, then `POST /rounds` after each round; no rematches |
| `groups_knockout` | Groups then a bracket | Snake-drafted groups, qualifiers seated by `POST /promote` |
| `ladder` | None | Add challenges as they are agreed with `POST /matches` |

## Layout

```
app/
  api/routes/      auth, users, teams, sports, tournaments, matches
  core/            settings, password hashing, JWT, auth dependencies
  db/              motor client, indexes, JSON-schema validators
  models/          request and response schemas
  services/
    formats/       one module per tournament format, all pure functions
    fixtures.py    picks the format
    scoring.py     turns a submitted score into a result
    standings.py   league tables and tiebreakers
    progression.py moves winners and losers along the bracket
    tournaments.py persistence, scheduling, participant ids
scripts/           database setup and demo data
tests/             fixture generators, scoring, standings, full bracket playthroughs
```

## Tests

```bash
pytest -q
```

Twenty tests, no database needed: they cover pairing maths, byes, seeding, Swiss
rematch avoidance, group qualification, scoring rules, tiebreakers, and playing a whole
single- and double-elimination bracket from first round to grand final.

## Adding a sport

Append to `scripts/sports_catalogue.json` and re-run `python scripts/create_db.py`, or
`PUT /api/v1/sports/{key}` as an admin:

```json
{
  "key": "squash", "name": "Squash", "team_size": 1, "default_format": "ladder",
  "scoring": { "unit": "points", "mode": "sets", "sets_to_win": 3, "target_score": 11,
               "allow_draw": false, "points_win": 3, "points_draw": 0, "points_loss": 0,
               "tiebreakers": ["points", "diff", "scored", "wins"] }
}
```

No code changes: scoring, standings and every format work off that profile.
