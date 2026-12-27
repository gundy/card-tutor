// Slow experiment: compare analysis evaluators (dd vs honest continuations).
import { it } from 'vitest';
import { makeRng, cardLabel, type Card } from '../src/engine/cards';
import { DEFAULT_RULES, applyAction, dealHand, handResult, type HandState, type Action } from '../src/engine/game';
import { analyze, type Evaluator } from '../src/ai/analysis';
import { generateDrill } from '../src/ai/drills';
import { heuristicAction } from '../src/ai/heuristics';

const MODE = process.env.EXP ?? 'agree';

it('evaluators', () => {
  if (MODE === 'agree') {
    const rng = makeRng(31);
    const tally: Record<string, number> = { ddVsNested: 0, ddVsHeur: 0, nestedVsHeur: 0, n: 0, ddLoss: 0 };
    for (let i = 0; i < 60; i++) {
      const s = generateDrill(i % 2 ? 'lead' : 'follow', 4, false, rng)!;
      const dd = analyze(s, { samples: 100, seed: i });
      if (dd.options.length < 2) continue;
      const ne = analyze(s, { samples: 40, seed: i, evaluator: 'nested', innerSamples: 8 });
      const he = analyze(s, { samples: 100, seed: i, evaluator: 'heuristic' });
      const c = (a: Action) => cardLabel((a as { card: Card }).card);
      tally.n++;
      if (c(dd.best.action) !== c(ne.best.action)) {
        tally.ddVsNested++;
        // how much worse is dd's choice according to the honest (nested) evaluation?
        const ddInNested = ne.options.find((o) => c(o.action) === c(dd.best.action))!;
        tally.ddLoss += ne.best.ev - ddInNested.ev;
        console.log(`trick ${s.tricks.length}: dd=${c(dd.best.action)} nested=${c(ne.best.action)} heur=${c(he.best.action)} | nested EVs ${ne.options.map((o) => c(o.action) + ' ' + o.ev.toFixed(2)).join(', ')}`);
      }
      if (c(dd.best.action) !== c(he.best.action)) tally.ddVsHeur++;
      if (c(ne.best.action) !== c(he.best.action)) tally.nestedVsHeur++;
    }
    console.log('AGREE', JSON.stringify(tally));
    return;
  }
  // Head-to-head on duplicate deals; bidding identical (dd) for both, play by evaluator.
  const [ea, eb] = MODE.split('-') as [Evaluator | 'solid', Evaluator | 'solid'];
  const pick = (s: HandState, e: Evaluator | 'solid', r: () => number): Action => {
    if (s.phase !== 'play') return analyze(s, { samples: 20, seed: Math.floor(r() * 1e9) }).best.action;
    if (e === 'solid') return heuristicAction(s, 'solid', r);
    return analyze(s, { samples: e === 'nested' ? 20 : 40, seed: Math.floor(r() * 1e9), evaluator: e, innerSamples: 5 }).best.action;
  };
  const hands = Number(process.env.HANDS ?? 40);
  let net = 0, count = 0;
  for (let h = 0; h < hands; h++) {
    for (const swap of [false, true]) {
      let s = dealHand({ ...DEFAULT_RULES }, h % 4, makeRng(5000 + h));
      const r = makeRng(h * 13 + 1);
      while (s.phase !== 'handOver' && s.phase !== 'passedOut') {
        const teamA = (s.turn % 2 === 0) !== swap;
        s = applyAction(s, pick(s, teamA ? ea : eb, r));
      }
      if (s.phase === 'passedOut') continue;
      const res = handResult(s);
      net += swap ? res.points[1] - res.points[0] : res.points[0] - res.points[1];
      count++;
    }
  }
  console.log(`MATCH ${MODE}: ${ea} nets ${(net / count).toFixed(3)} pts/hand over ${count} hands`);
}, 3_600_000);
