// Slow: plays cribbage bot levels against each other (2-player, alternating first deal). Run with `npm run strength`.
import { it } from 'vitest';
import { makeRng } from '@tutor/cards';
import { DEFAULT_RULES, applyAction, deal, newGame } from '../src/engine/game';
import { botAction, type AiLevel } from '../src/ai/bots';

function match(a: AiLevel, b: AiLevel, games: number) {
  let winsA = 0, margin = 0;
  for (let g = 0; g < games; g++) {
    const rng = makeRng(900 + g);
    let s = newGame({ ...DEFAULT_RULES }, g % 2, rng);
    while (s.phase !== 'gameOver') {
      if (s.phase === 'handOver') { s = deal(s, (s.dealer + 1) % 2, rng); continue; }
      if (s.phase === 'discard') {
        for (const p of [0, 1]) if (!s.discards[p]) s = applyAction(s, botAction(s, p === 0 ? a : b, rng, p));
        continue;
      }
      const p = s.phase === 'play' ? s.turn : 0;
      s = applyAction(s, botAction(s, p === 0 ? a : b, rng));
    }
    if (s.winner === 0) winsA++;
    margin += s.scores[0] - s.scores[1];
  }
  return `${a} beat ${b} in ${winsA}/${games} games, average margin ${(margin / games).toFixed(1)}`;
}

it('strength', () => {
  console.log('STRENGTH', match('solid', 'beginner', 100));
  console.log('STRENGTH', match('expert', 'solid', 60));
}, 3_600_000);
