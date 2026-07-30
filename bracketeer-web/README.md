# Bracketeer Web

The Next.js front end for **Bracketeer**, a tournament runner for any sport.
Pairs with [`bracketeer-api`](../bracketeer-api).

## Run it

```bash
cp .env.example .env.local     # API_URL=http://localhost:8000/api/v1
npm install
npm run dev
```

Open http://localhost:3000. Start the API first, and if you ran the demo seed you can
sign in with `admin@bracketeer.app` / `bracketeer123`.

## Screens

| Route | What it does |
| --- | --- |
| `/` | The pitch, with a live-looking results board |
| `/login`, `/register` | Email and password, JWT kept in an httpOnly cookie |
| `/dashboard` | Counts, the next fixtures across every tournament, recent tournaments |
| `/tournaments` | All tournaments, filtered by state |
| `/tournaments/new` | Name it, pick a sport and format, choose entries, set the draw order |
| `/tournaments/[id]` | Fixtures, table, bracket and line-up, plus the organizer controls |
| `/teams` | Create teams, add players, see squads at a glance |
| `/players` | Everyone registered, their teams and role |

From a tournament page an organizer can make the draw, clear it, pair the next Swiss
round, seat group qualifiers into the knockout, and put in results.

## How it is put together

- **App Router, server components by default.** Pages fetch from the API on the server
  in `src/lib/api.ts`, so the token never reaches the browser.
- **Server actions** in `src/lib/actions.ts` handle every write. Forms work through
  them directly, so buttons like *Make the draw* need no client JavaScript.
- **Client components only where interaction demands it**: the score dialog, the
  tournament builder, the team form, the auth forms.
- **Auth** is a JWT in an httpOnly cookie set by `src/lib/session.ts`. `requireUser()`
  in the app layout redirects to `/login` when it is missing.

```
src/
  app/
    (app)/            authenticated shell: dashboard, tournaments, teams, players
    login, register   public auth screens
    page.tsx          landing page
  components/         ScoreStrip, BracketBoard, StandingsTable, dialogs and forms
  lib/                api client, session, server actions, types, formatting
```

## Design notes

The interface is built around the **score strip**: one fixture on one line, names
converging on a pair of monospace score tiles, with a coloured rule down the left edge
carrying the state of the match. The same strip is reused in the bracket cards and on
the landing page, so the product looks like the thing it produces — a results board.

- **Type**: Archivo for display, set in tight uppercase for headings; Public Sans for
  running text; JetBrains Mono for anything numeric, so scores, seeds and tables line
  up in columns.
- **Colour**: ink `#12172A` on cool paper `#EDEFF4`, ultramarine `#2A3AE0` for actions,
  teal for live, red for losses, amber for anything waiting. Winners are marked by
  weight and a filled ink tile rather than colour, so the board stays readable for
  colour-blind users and in print.
- **Texture**: a single hairline repeating down the page, like court markings under
  the content. That is the only decoration.
- Keyboard focus is always visible, layouts reflow to a phone, and animation is limited
  to hover states, which are dropped entirely under `prefers-reduced-motion`.

## Scripts

```bash
npm run dev        # development server
npm run build      # production build
npm start          # serve the production build
npm run typecheck  # tsc --noEmit
npm run lint       # next lint
```

## Docker

```bash
docker build -t bracketeer-web .
docker run -p 3000:3000 -e API_URL=http://host.docker.internal:8000/api/v1 bracketeer-web
```
