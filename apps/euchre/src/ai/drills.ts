// Generate practice positions where the human (seat 0) has a decision to make.

import { type Rng, SUITS, suitOf } from '../engine/cards';
import { type HandState, type NumPlayers, type Rules, applyAction, currentTrick, dealHand } from '../engine/game';
import { evaluateBid, heuristicAction, thresholds } from './heuristics';

export type DrillType = 'bid1' | 'bid2' | 'loner' | 'discard' | 'lead' | 'follow';

export const DRILL_INFO: Record<DrillType, { label: string; blurb: string }> = {
  bid1: { label: 'Order up or pass', blurb: 'First round of bidding: should you order the up card (or pick it up as dealer)?' },
  bid2: { label: 'Naming trump', blurb: 'Second round: the up card was turned down. Name a suit or pass?' },
  loner: { label: 'Going alone', blurb: 'Strong hands: call with your partner, or go alone for 4 points?' },
  discard: { label: 'Dealer\'s discard', blurb: 'You picked up the up card. Which card do you bury?' },
  lead: { label: 'Leading', blurb: 'It\'s your lead. Which card starts the trick?' },
  follow: { label: 'Following', blurb: 'A card has been led. What do you play?' },
};

function matches(s: HandState, type: DrillType, minTrick: number): boolean {
  if (s.turn !== 0) return false;
  switch (type) {
    case 'bid1':
      return s.phase === 'bid1';
    case 'bid2':
      return s.phase === 'bid2';
    case 'loner': {
      if ((s.phase !== 'bid1' && s.phase !== 'bid2') || s.rules.numPlayers !== 4) return false;
      const th = thresholds(s);
      const suits = s.phase === 'bid1' ? [suitOf(s.upCard)] : SUITS.filter((x) => x !== suitOf(s.upCard));
      return suits.some((x) => evaluateBid(s, 0, x, s.phase === 'bid1' ? 1 : 2).total >= th.alone - 2.2);
    }
    case 'discard':
      return s.phase === 'discard';
    case 'lead':
      return s.phase === 'play' && (currentTrick(s)?.plays.length ?? 0) === 0 && s.tricks.length >= minTrick;
    case 'follow':
      return s.phase === 'play' && (currentTrick(s)?.plays.length ?? 0) > 0 && s.tricks.length >= minTrick;
  }
}

export function generateDrill(type: DrillType, numPlayers: NumPlayers, stickDealer: boolean, rng: Rng): HandState | null {
  const rules: Rules = { numPlayers: type === 'loner' ? 4 : numPlayers, stickDealer, allowLoner: true, target: 10 };
  for (let attempt = 0; attempt < 3000; attempt++) {
    const dealer = type === 'discard' ? 0 : Math.floor(rng() * rules.numPlayers);
    let s = dealHand(rules, dealer, rng);
    const minTrick = 1 + Math.floor(rng() * 4);
    let guard = 0;
    while (guard++ < 40) {
      if (matches(s, type, minTrick)) return s;
      if (s.phase === 'handOver' || s.phase === 'passedOut') break;
      // Fast rejections for bidding drills.
      if (type === 'bid1' && s.phase !== 'bid1') break;
      if ((type === 'bid2' || type === 'loner' || type === 'discard') && s.phase === 'play') break;
      s = applyAction(s, heuristicAction(s, 'solid', rng));
    }
  }
  return null;
}
