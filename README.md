# Card game tutors

Two separate web apps for learning card-game strategy, built from one npm-workspaces repository and sharing their
card display and coaching UI.

| App | Folder | Dev URL |
| --- | --- | --- |
| Euchre Tutor | [apps/euchre](apps/euchre) | http://localhost:5173 |
| Cribbage Tutor | [apps/cribbage](apps/cribbage) | http://localhost:5174 |

## Commands (from the repository root)

```sh
npm install            # installs every workspace
npm run dev:euchre     # start the euchre site
npm run dev:cribbage   # start the cribbage site
npm test               # run all tests (shared packages and both apps)
npm run typecheck
npm run build          # builds both sites into apps/*/dist
```

Each app is a standalone static site. Deploy each app's `dist/` folder on its own.

## Deploying to Cloudflare

Each site is its own Cloudflare Worker that only serves static files, configured by `apps/<app>/wrangler.jsonc`.
The `name` in each file must match the Worker's name in the Cloudflare dashboard.

**From your machine:** `npm run deploy -w @tutor/euchre` (or `@tutor/cribbage`) builds the site and deploys it.

**Workers Builds (Git integration):** connect both Workers to this repository and leave the root directory as the
repository root:

| Setting | Euchre Worker | Cribbage Worker |
| --- | --- | --- |
| Build command | `npm run build -w @tutor/euchre` | `npm run build -w @tutor/cribbage` |
| Deploy command | `npx wrangler deploy --config apps/euchre/wrangler.jsonc` | `npx wrangler deploy --config apps/cribbage/wrangler.jsonc` |
| Build variable (optional) | `VITE_CRIBBAGE_URL` = the cribbage site's URL | `VITE_EUCHRE_URL` = the euchre site's URL |

The Node version comes from `.nvmrc`. The header link to the other site appears only when its URL variable is set
at build time (in local development it points at the other dev server).

## Layout

```
packages/
  cards/   @tutor/cards  suits, ranks, card labels, seeded RNG, shuffle, combinations
  ui/      @tutor/ui     CardView, AppShell, Modal/Panel, grading vocabulary, coach explanation panel, theme.css
apps/
  euchre/    rules engine, double-dummy solver, Monte Carlo coach, React UI
  cribbage/  rules engine, discard and pegging analysis, board strategy, React UI
```

The shared packages are consumed as TypeScript source (their `exports` point at `src/`), so there is no
separate build step. Vite and `tsc` compile them as part of each app.

## Cribbage Tutor

- **Play** 2-player, 3-player or 4-player partners to 121 against Beginner, Solid or Expert bots. The game shows a
  pegboard with front and back pegs, the running count, each player's played cards, and a scoring log.
- **Coach:** hints, plus live grading of every discard and pegging play, with take-backs. A board-position panel
  says whether to play offence or defence, and handles endgame "need" maths.
- **Counting practice:** count your own hand and crib, with optional muggins.
- **Hand recap:** who threw what, every pegging count with points, and every show breakdown.
- **Drills:** counting, discarding and pegging.
- **Learn:** a strategy guide.

How it decides: discards are scored exactly over every possible starter, and the crib is estimated by sampling the
cards you can't see. Pegging advice deals out the unseen cards many times, respecting known "go"s, and plays out
the rest of the count with rule-of-thumb players who see only their own cards.

See [apps/euchre/README.md](apps/euchre/README.md) for the euchre app.
