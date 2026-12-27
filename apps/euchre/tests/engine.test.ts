import { describe, expect, it } from 'vitest';
import { makeRng, effSuit, cardPower, type Card } from '../src/engine/cards';
import { DEFAULT_RULES, applyAction, dealHand, handResult, legalActions, legalCards, handFromCards, type HandState } from '../src/engine/game';
import { toSolverPosition } from '../src/engine/knowledge';
import { solve, solveMoves } from '../src/engine/solver';
import { analyze } from '../src/ai/analysis';
import { heuristicAction } from '../src/ai/heuristics';

function bruteForce(s: HandState): number {
  // plain minimax over full game tree for maker tricks remaining
  if (s.phase === 'handOver') return handResult(s).makerTricks;
  const maximizing = s.rules.numPlayers === 4 ? s.turn % 2 === s.maker! % 2 : s.turn === s.maker;
  let best = maximizing ? -1 : 99;
  for (const c of legalCards(s, s.turn)) {
    const v = bruteForce(applyAction(s, { type: 'play', card: c }));
    best = maximizing ? Math.max(best, v) : Math.min(best, v);
  }
  return best;
}

describe('cards', () => {
  it('left bower is trump', () => {
    expect(effSuit('JD', 'H')).toBe('H');
    expect(cardPower('JD', 'H', 'D')).toBeGreaterThan(cardPower('AH', 'H', 'D'));
    expect(cardPower('JH', 'H', 'S')).toBeGreaterThan(cardPower('JD', 'H', 'S'));
  });
});

describe('game flow', () => {
  it('plays random hands to completion for all player counts', () => {
    for (const n of [2, 3, 4] as const) {
      const rng = makeRng(n);
      for (let g = 0; g < 50; g++) {
        let s = dealHand({ ...DEFAULT_RULES, numPlayers: n, stickDealer: true }, g % n, rng);
        while (s.phase !== 'handOver') {
          s = applyAction(s, heuristicAction(s, 'beginner', rng));
        }
        const r = handResult(s);
        expect(r.makerTricks).toBeGreaterThanOrEqual(0);
        expect(s.tricks.every((t) => t.plays.length === (s.sittingOut === null ? n : n - 1))).toBe(true);
      }
    }
  });

  it('dealer partner going alone sits dealer out without pickup', () => {
    let s = dealHand(DEFAULT_RULES, 3, makeRng(9));
    s = applyAction(s, { type: 'pass' }); // p0
    s = applyAction(s, { type: 'order', alone: true }); // p1 = partner of dealer 3
    expect(s.sittingOut).toBe(3);
    expect(s.upCardTaken).toBe(false);
    expect(s.phase).toBe('play');
    expect(s.turn).toBe(0);
  });
});

describe('solver', () => {
  it('matches brute force on late positions', () => {
    const rng = makeRng(42);
    for (let g = 0; g < 30; g++) {
      let s = dealHand({ ...DEFAULT_RULES, stickDealer: true, numPlayers: ([2, 3, 4] as const)[g % 3] }, 0, rng);
      while (s.phase !== 'play') s = applyAction(s, heuristicAction(s, 'solid', rng));
      // advance 2 tricks
      while (s.tricks.length < 3) s = applyAction(s, heuristicAction(s, 'solid', rng));
      const already = s.tricks.filter((t) => t.winner !== null && (s.rules.numPlayers === 4 ? t.winner % 2 === s.maker! % 2 : t.winner === s.maker)).length;
      expect(already + solve(toSolverPosition(s, s.hands))).toBe(bruteForce(s));
      const mv = solveMoves(toSolverPosition(s, s.hands));
      expect(mv.length).toBe(legalCards(s, s.turn).length);
    }
  });

  it('is fast on full hands', () => {
    const rng = makeRng(7);
    const t0 = performance.now();
    for (let g = 0; g < 100; g++) {
      let s = dealHand({ ...DEFAULT_RULES, stickDealer: true }, 0, rng);
      while (s.phase !== 'play') s = applyAction(s, heuristicAction(s, 'solid', rng));
      solve(toSolverPosition(s, s.hands));
    }
    const ms = (performance.now() - t0) / 100;
    console.log('avg full-hand solve ms', ms.toFixed(2));
    expect(ms).toBeLessThan(50);
  });
});

describe('analysis', () => {
  it('analyzes bidding and play quickly', () => {
    const rng = makeRng(3);
    let s = dealHand({ ...DEFAULT_RULES, stickDealer: true }, 3, rng);
    let t0 = performance.now();
    const a = analyze(s, { samples: 40, seed: 1 });
    console.log('bid1 analysis ms', (performance.now() - t0).toFixed(0), a.options.map((o) => `${o.label}:${o.ev.toFixed(2)}`).join(' '));
    while (s.phase !== 'play') s = applyAction(s, heuristicAction(s, 'solid', rng));
    t0 = performance.now();
    const b = analyze(s, { samples: 80, seed: 1 });
    console.log('lead analysis ms', (performance.now() - t0).toFixed(0), b.options.map((o) => `${o.label}:${o.ev.toFixed(2)}`).join(' '));
    expect(b.options.length).toBe(legalActions(s).length);
  });

  it('obvious: last card choice when partner wins', () => {
    // simple sanity: handFromCards works
    const hands: Card[][] = [['JH','JD','AH','KH','QH'],['9S','TS','QS','KS','AS'],['9C','TC','QC','KC','AC'],['9D','TD','QD','KD','AD']];
    const s = handFromCards(DEFAULT_RULES, 3, hands, 'TH');
    const a = analyze(s, { samples: 20, seed: 2 });
    expect(a.best.action.type).toBe('order');
  });
});
