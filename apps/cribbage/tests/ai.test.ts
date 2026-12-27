import { describe, expect, it } from 'vitest';
import { makeRng } from '@tutor/cards';
import type { Card } from '../src/engine/cards';
import { DEFAULT_RULES, actor, applyAction, dealFixed, deal, newGame, type CribState } from '../src/engine/game';
import { analyzeDiscard } from '../src/ai/discard';
import { analyzePeg, samplePegWorld } from '../src/ai/pegging';
import { botAction, type AiLevel } from '../src/ai/bots';
import { explainDiscard, explainPeg } from '../src/ai/explain';

const h = (s: string) => s.split(' ') as Card[];

describe('discard analysis', () => {
  it('keeps the 5s and throws sensibly', () => {
    const s = dealFixed(DEFAULT_RULES, 1, [h('5H 5D JC QS 2H 9C'), h('AH 3D 7C 8S KH 4C')]);
    const t0 = performance.now();
    const an = analyzeDiscard(s, 0, { seed: 1 });
    console.log('discard analysis ms', (performance.now() - t0).toFixed(0), an.options.slice(0, 3).map((o) => `${o.discard.join('')} net ${o.net.toFixed(2)}`));
    expect(an.best.keep).toEqual(expect.arrayContaining(['5H', '5D']));
    const ex = explainDiscard(s, 0, an, h('5H 5D'));
    expect(['mistake', 'blunder']).toContain(ex.verdict!.grade);
    console.log(JSON.stringify(ex, null, 1));
  });
  it('hand EV of 5-5-5-J matches known value range', () => {
    const s = dealFixed(DEFAULT_RULES, 0, [h('5H 5D 5S JC 2H 9C'), h('AH 3D 7C 8S KH 4C')]);
    const an = analyzeDiscard(s, 0, { seed: 1 });
    const o = an.options.find((x) => x.keep.every((c) => ['5H', '5D', '5S', 'JC'].includes(c)))!;
    expect(o.handNow).toBe(14);
    expect(o.handEV).toBeGreaterThan(16); // ≈16.6: a 10-card starter (15 of 46) makes 20+
  });
});

describe('pegging analysis', () => {
  it('only uses what the player can see', () => {
    const rng = makeRng(4);
    let checked = 0;
    for (let g = 0; g < 30; g++) {
      let s: CribState = newGame({ ...DEFAULT_RULES, numPlayers: ([2, 3, 4] as const)[g % 3] }, g % 2, rng);
      while (s.phase === 'discard') s = applyAction(s, botAction(s, 'solid', rng));
      const steps = Math.floor(rng() * 4);
      for (let k = 0; k < steps && s.phase === 'play'; k++) s = applyAction(s, botAction(s, 'solid', rng));
      if (s.phase !== 'play') continue;
      const p = s.turn;
      const alt: CribState = { ...s, toPlay: samplePegWorld(s, p, makeRng(g + 77)) };
      const a = analyzePeg(s, p, { samples: 20, seed: 3 });
      const b = analyzePeg(alt, p, { samples: 20, seed: 3 });
      expect(b.options).toEqual(a.options);
      checked++;
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('avoids leaving 21 or leading a 5', () => {
    // Leading: holding 5 and 4: should not lead the 5.
    let s = dealFixed(DEFAULT_RULES, 1, [h('5H 4D KC QS 2H 9C'), h('AH 3D 7C 8S KH 6C')], undefined, '8D');
    s = applyAction(s, { type: 'discard', player: 0, cards: h('2H 9C') });
    s = applyAction(s, { type: 'discard', player: 1, cards: h('AH 3D') });
    const t0 = performance.now();
    const an = analyzePeg(s, 0, { seed: 2 });
    console.log('peg analysis ms', (performance.now() - t0).toFixed(0), an.options.map((o) => `${o.card} ${o.ev.toFixed(2)}`).join(', '));
    expect(an.best.card).not.toBe('5H');
    console.log(JSON.stringify(explainPeg(s, 0, an, '5H'), null, 1));
  });
});

describe('bots', () => {
  it('play full games at every level and player count', () => {
    for (const n of [2, 3, 4] as const) {
      for (const level of ['beginner', 'solid', 'expert'] as AiLevel[]) {
        const rng = makeRng(n * 3 + level.length);
        let s = newGame({ ...DEFAULT_RULES, numPlayers: n, target: level === 'expert' ? 31 : 121 }, 0, rng);
        let guard = 0;
        while (s.phase !== 'gameOver' && guard++ < 3000) {
          if (s.phase === 'handOver') s = deal(s, (s.dealer + 1) % n, rng);
          else s = applyAction(s, botAction(s, level, rng));
        }
        expect(s.phase).toBe('gameOver');
        void actor;
      }
    }
  }, 120000);
});
