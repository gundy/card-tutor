import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/engine/cards';
import { DEFAULT_RULES, applyAction, dealHand } from '../src/engine/game';
import { analyze } from '../src/ai/analysis';
import { explain } from '../src/ai/explain';
import { heuristicAction } from '../src/ai/heuristics';
import { generateDrill, type DrillType } from '../src/ai/drills';

describe('coach explanations', () => {
  it('explains every decision type without crashing', () => {
    for (const n of [2, 3, 4] as const) {
      const rng = makeRng(100 + n);
      for (let g = 0; g < 6; g++) {
        let s = dealHand({ ...DEFAULT_RULES, numPlayers: n, stickDealer: g % 2 === 0 }, g % n, rng);
        while (s.phase !== 'handOver' && s.phase !== 'passedOut') {
          const an = analyze(s, { samples: 8, seed: g });
          const a = heuristicAction(s, 'solid', rng);
          const ex = explain(s, an, a);
          expect(ex.headline.length).toBeGreaterThan(0);
          expect(ex.verdict).toBeDefined();
          s = applyAction(s, a);
        }
      }
    }
  });

  it('prints a sample explanation', () => {
    const rng = makeRng(5);
    let s = dealHand(DEFAULT_RULES, 3, rng);
    const an = analyze(s, { samples: 30, seed: 1 });
    const ex = explain(s, an, { type: 'pass' });
    console.log(JSON.stringify(ex, null, 2));
    while (s.phase !== 'play') s = applyAction(s, heuristicAction(s, 'solid', rng));
    while (s.turn !== 0) s = applyAction(s, heuristicAction(s, 'solid', rng));
    const an2 = analyze(s, { samples: 60, seed: 1 });
    console.log(JSON.stringify(explain(s, an2), null, 2));
  });

  it('generates every drill type', () => {
    const rng = makeRng(77);
    for (const t of ['bid1', 'bid2', 'loner', 'discard', 'lead', 'follow'] as DrillType[]) {
      for (const n of [2, 3, 4] as const) {
        const d = generateDrill(t, n, false, rng);
        expect(d, `${t} ${n}`).not.toBeNull();
        expect(d!.turn).toBe(0);
      }
    }
  });
});
