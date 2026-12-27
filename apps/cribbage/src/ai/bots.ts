import type { Rng } from '../engine/cards';
import { type Action, type CribState, actor, playable } from '../engine/game';
import { boardPosition } from './board';
import { analyzeDiscard, simpleDiscard } from './discard';
import { analyzePeg, heuristicPeg } from './pegging';

export type AiLevel = 'beginner' | 'solid' | 'expert';

export const AI_LEVEL_LABEL: Record<AiLevel, string> = { beginner: 'Beginner', solid: 'Solid', expert: 'Expert' };
export const AI_INFO: Record<AiLevel, string> = {
  beginner: 'Keeps whatever looks pretty and pegs carelessly.',
  solid: 'Keeps points, protects the crib, and pegs by rules of thumb, adjusting to the board.',
  expert: 'Works out every possible starter and crib for its discards, and plays out the rest of the count many times before each card it pegs.',
};

/** Choose an action for seat `p` (defaults to whoever must act; during the discard any seat may act). */
export function botAction(s: CribState, level: AiLevel, rng: Rng = Math.random, p: number = actor(s)): Action {
  if (s.phase === 'discard') {
    if (level === 'expert') return { type: 'discard', player: p, cards: analyzeDiscard(s, p, { samples: 250 }).best.discard };
    return { type: 'discard', player: p, cards: simpleDiscard(s, p, rng, level === 'beginner') };
  }
  if (s.phase === 'play') {
    const opts = playable(s, p);
    if (opts.length === 1) return { type: 'play', card: opts[0] };
    if (level === 'beginner' && rng() < 0.35) return { type: 'play', card: opts[Math.floor(rng() * opts.length)] };
    if (level === 'expert') return { type: 'play', card: analyzePeg(s, p, { samples: 120 }).best.card };
    return { type: 'play', card: heuristicPeg(s, p, level === 'solid' ? boardPosition(s, p).mode : 'balanced') };
  }
  return { type: 'count' };
}
