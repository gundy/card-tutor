import { it } from 'vitest';
// Slow: plays bot levels against each other on duplicate deals. Run with `npm run strength`.
import { makeRng } from '../src/engine/cards';
import { DEFAULT_RULES, applyAction, dealHand, handResult, type HandState, type Action } from '../src/engine/game';
import { analyze } from '../src/ai/analysis';
import { heuristicAction } from '../src/ai/heuristics';

type L = 'beginner' | 'solid' | 'expert';
function act(s: HandState, l: L, rng: () => number): Action {
  if (l === 'expert') return analyze(s, { samples: s.phase === 'play' ? 30 : 16, seed: Math.floor(rng() * 1e9) }).best.action;
  return heuristicAction(s, l, rng);
}
function match(a: L, b: L, hands: number) {
  // team 0 (seats 0,2) = a, team 1 = b. Same deals played twice with sides swapped to cut luck.
  let net = 0;
  for (let h = 0; h < hands; h++) {
    for (const swap of [false, true]) {
      const rng = makeRng(1000 + h);
      let s = dealHand({ ...DEFAULT_RULES }, h % 4, rng);
      const prng = makeRng(h * 7 + (swap ? 1 : 0));
      while (s.phase !== 'handOver' && s.phase !== 'passedOut') {
        const teamA = (s.turn % 2 === 0) !== swap;
        s = applyAction(s, act(s, teamA ? a : b, prng));
      }
      if (s.phase === 'passedOut') continue;
      const r = handResult(s);
      const pA = swap ? r.points[1] - r.points[0] : r.points[0] - r.points[1];
      net += pA;
    }
  }
  return net / (hands * 2);
}
it('strength', () => {
  console.log('solid vs beginner, net pts/hand for solid:', match('solid', 'beginner', 400).toFixed(3));
  console.log('expert vs solid, net pts/hand for expert:', match('expert', 'solid', 60).toFixed(3));
}, 600000);
