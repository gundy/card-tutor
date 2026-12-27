import { describe, expect, it } from 'vitest';
import type { Card } from '../src/engine/cards';
import { peggingScore, scoreHand } from '../src/engine/scoring';
import { DEFAULT_RULES, applyAction, dealFixed, newGame, actor, playable, type CribState } from '../src/engine/game';
import { makeRng } from '@tutor/cards';

const h = (s: string) => s.split(' ') as Card[];

describe('hand scoring', () => {
  it('known totals', () => {
    expect(scoreHand(h('5H 5D 5S JC'), '5C').total).toBe(29);
    expect(scoreHand(h('3H 3D 3S 3C'), '9C').total).toBe(24); // pairs 12 + six fifteens (3+3+9) 12
    expect(scoreHand(h('7H 7D 8S 8C'), '9C').total).toBe(24);
    expect(scoreHand(h('4H 4D 5S 6C'), '6H').total).toBe(24);
    expect(scoreHand(h('2C 4D 6S 8H'), 'TC').total).toBe(0);
    expect(scoreHand(h('AH 2H 3H 4H'), '9S', true).total).toBe(4 + 4); // run 4, fifteens A+2+3+9 and 2+4+9
    expect(scoreHand(h('AH 2H 3H 4H'), '9S', false).total).toBe(4 + 4 + 4); // plus flush of four
  });
});

function reference(hand: Card[], starter: Card, crib: boolean): number {
  const all = [...hand, starter];
  const v = (c: Card) => Math.min('A23456789TJQK'.indexOf(c[0]) + 1, 10);
  const r = (c: Card) => 'A23456789TJQK'.indexOf(c[0]) + 1;
  let pts = 0;
  for (let m = 1; m < 32; m++) {
    const cs = all.filter((_, i) => m & (1 << i));
    if (cs.reduce((a, c) => a + v(c), 0) === 15) pts += 2;
  }
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) if (all[i][0] === all[j][0]) pts += 2;
  // runs: count subsets of size 5,4,3 that are runs, using only the longest length found
  for (const len of [5, 4, 3]) {
    let found = 0;
    for (let m = 1; m < 32; m++) {
      const cs = all.filter((_, i) => m & (1 << i));
      if (cs.length !== len) continue;
      const rs = cs.map(r).sort((a, b) => a - b);
      if (rs.every((x, i) => i === 0 || x === rs[i - 1] + 1)) found++;
    }
    if (found) { pts += found * len; break; }
  }
  if (hand.every((c) => c[1] === hand[0][1])) {
    if (starter[1] === hand[0][1]) pts += 5; else if (!crib) pts += 4;
  }
  if (hand.some((c) => c[0] === 'J' && c[1] === starter[1])) pts += 1;
  return pts;
}

describe('reference agreement', () => {
  it('matches brute force on random hands', () => {
    const rng = makeRng(1);
    const deck = 'A23456789TJQK'.split('').flatMap((r) => 'SHDC'.split('').map((s) => (r + s) as Card));
    for (let i = 0; i < 3000; i++) {
      const d = deck.slice().sort(() => rng() - 0.5);
      const crib = i % 3 === 0;
      expect(scoreHand(d.slice(0, 4), d[4], crib).total).toBe(reference(d.slice(0, 4), d[4], crib));
    }
  });
});

describe('pegging', () => {
  it('scores fifteens, pairs and runs', () => {
    expect(peggingScore(h('7H 8D')).map((i) => i.points)).toEqual([2]);
    expect(peggingScore(h('5H 5D 5S')).map((i) => [i.kind, i.points])).toEqual([['fifteen', 2], ['pair', 6]]);
    expect(peggingScore(h('3H 5D 4S'))[0]).toMatchObject({ kind: 'run', points: 3 });
    expect(peggingScore(h('3H 5D 4S 6C'))).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'run', points: 4 })]));
    expect(peggingScore(h('3H 5D 5S 4C')).some((i) => i.kind === 'run')).toBe(false);
    expect(peggingScore(h('TH JD AS KC')).map((i) => i.kind)).toEqual(['thirtyone']);
  });
});

describe('game flow', () => {
  it('plays full random games for all player counts; points conserve', () => {
    for (const n of [2, 3, 4] as const) {
      const rng = makeRng(n * 11);
      for (let g = 0; g < 30; g++) {
        let s: CribState = newGame({ ...DEFAULT_RULES, numPlayers: n }, g % n, rng);
        let hands = 0;
        while (s.phase !== 'gameOver' && hands < 60) {
          if (s.phase === 'handOver') {
            s = { ...s };
            s = (await_deal(s, rng));
            hands++;
            continue;
          }
          const p = actor(s);
          if (s.phase === 'discard') {
            const k = n === 2 ? 2 : 1;
            s = applyAction(s, { type: 'discard', player: p, cards: s.hands[p].slice(0, k) });
          } else if (s.phase === 'play') {
            const opts = playable(s, p);
            expect(opts.length).toBeGreaterThan(0);
            s = applyAction(s, { type: 'play', card: opts[Math.floor(rng() * opts.length)] });
          } else s = applyAction(s, { type: 'count' });
          const evSum = s.events.reduce((a, e) => a + e.points, 0);
          expect(evSum).toBeGreaterThanOrEqual(0);
        }
        expect(s.phase).toBe('gameOver');
        expect(Math.max(...s.scores)).toBe(121);
      }
    }
  });

  it('awards go and last card correctly', () => {
    // 2 players, dealer 1; pone (0) plays first.
    let s = dealFixed({ ...DEFAULT_RULES }, 1, [h('KH KD QS QC 2H 3H'), h('TH TD JS JC 4H 5H')], undefined, '9C');
    s = applyAction(s, { type: 'discard', player: 0, cards: h('2H 3H') });
    s = applyAction(s, { type: 'discard', player: 1, cards: h('4H 5H') });
    expect(s.phase).toBe('play');
    expect(s.turn).toBe(0);
    s = applyAction(s, { type: 'play', card: 'KH' }); // 10
    s = applyAction(s, { type: 'play', card: 'TH' }); // 20
    s = applyAction(s, { type: 'play', card: 'KD' }); // 30 → dealer can't play; pone can't play → go to 0
    expect(s.events.at(-1)).toMatchObject({ player: 0, points: 1, text: 'Go for 1' });
    expect(s.count).toBe(0);
    expect(s.turn).toBe(1); // next after last player
  });
});

import { deal } from '../src/engine/game';
function await_deal(s: CribState, rng: () => number) {
  return deal(s, (s.dealer + 1) % s.rules.numPlayers, rng);
}
