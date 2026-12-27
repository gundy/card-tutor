import { describe, expect, it } from 'vitest';
import { makeRng } from '../src/engine/cards';
import { DEFAULT_RULES, applyAction, dealHand, type HandState } from '../src/engine/game';
import { sampleWorld } from '../src/engine/knowledge';
import { analyze } from '../src/ai/analysis';
import { heuristicAction } from '../src/ai/heuristics';

// The analysis must depend only on what the deciding player can see. Re-deal the hidden cards
// (consistently with that player's knowledge) and the results must not change at all.
describe('analysis uses only the deciding player\'s knowledge', () => {
  it('is unchanged when hidden cards are re-dealt', () => {
    const rng = makeRng(2024);
    let checked = 0;
    for (let g = 0; g < 40; g++) {
      const n = ([2, 3, 4] as const)[g % 3];
      let s: HandState = dealHand({ ...DEFAULT_RULES, numPlayers: n, stickDealer: true }, g % n, rng);
      const stopAt = Math.floor(rng() * 14);
      for (let k = 0; k < stopAt && s.phase !== 'handOver'; k++) s = applyAction(s, heuristicAction(s, 'solid', rng));
      if (s.phase === 'handOver' || s.phase === 'passedOut') continue;
      const me = s.turn;
      const alt = { ...s, hands: sampleWorld(s, me, makeRng(g + 999)) };
      // sanity: the alternative really differs somewhere hidden (usually)
      const a = analyze(s, { samples: 12, seed: 7 });
      const b = analyze(alt, { samples: 12, seed: 7 });
      expect(b.options.map((o) => [o.label, o.ev])).toEqual(a.options.map((o) => [o.label, o.ev]));
      checked++;
    }
    expect(checked).toBeGreaterThan(20);
  });
});

describe('coaching consistency', () => {
  it('re-analysing a position gives the same answer, and the recommended play always grades as best', async () => {
    const { coachSamples, gradeChoice } = await import('../src/ai/analysis');
    const rng = makeRng(77);
    let checked = 0;
    for (let g = 0; g < 25; g++) {
      let s: HandState = dealHand({ ...DEFAULT_RULES, stickDealer: true }, g % 4, rng);
      const stopAt = Math.floor(rng() * 14);
      for (let k = 0; k < stopAt && s.phase !== 'handOver'; k++) s = applyAction(s, heuristicAction(s, 'solid', rng));
      if (s.phase === 'handOver' || s.phase === 'passedOut') continue;
      const a = analyze(s, { samples: 20 });
      const b = analyze(s, { samples: 20 });
      expect(b.options).toEqual(a.options);
      expect(gradeChoice(a, a.best.action).grade).toBe('best');
      for (const o of a.options) expect(o.se).toBeGreaterThanOrEqual(0);
      void coachSamples;
      checked++;
    }
    expect(checked).toBeGreaterThan(10);
  }, 60000);
});
