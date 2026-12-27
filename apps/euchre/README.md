# Euchre Tutor

A web app for learning euchre strategy. You play against virtual players, and a coach explains each decision.

## Run it

From the repository root: `npm run dev:euchre` (http://localhost:5173). From this folder: `npm run dev`, `npm test`,
`npm run build` (output in `dist/`), `npm run strength` (slow: bot levels play each other on duplicate deals).

## What's in it

- **Play** against Beginner, Solid or Expert bots in 4-player partners, 3-player cutthroat or 2-player. Settings cover
  stick-the-dealer, going alone, the target score, open hands, live grading (with take-backs), a card tracker and
  game speed.
- **Coach**: the *What should I do?* button explains the best choice. With live grading on, each of your decisions is
  rated from Best to Blunder, and the coach can pause so you can take a move back.
- **Hand review**: step through every decision with all hands visible, and see the analysis for each one, from the
  point of view of whoever made it.
- **Drills**: practice positions for ordering up, naming trump, going alone, the dealer's discard, leading and
  following, scored against the expert analysis.
- **Learn**: a strategy guide.

## How the analysis works

`src/engine/solver.ts` is a double-dummy solver: alpha-beta search with a transposition table that finds best play
when every card is visible. `src/ai/analysis.ts` deals out the hidden cards many times. Each deal fits what the
deciding player knows: cards played, voids shown, the dealer's pickup, and inferences from the bidding. It solves
each deal and averages the net points for every option. `src/ai/explain.ts` turns those numbers, plus the
rule-of-thumb logic in `src/ai/heuristics.ts`, into the coach's explanations. Analysis runs in a Web Worker
(`src/ai/worker.ts`).
