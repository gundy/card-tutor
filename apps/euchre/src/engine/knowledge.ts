// What a player can know about hidden cards, and random "worlds" consistent with that knowledge.

import { type Card, type Rng, type Suit, effSuit, newDeck, shuffle } from './cards';
import { type HandState, currentTrick, isMakerSide, knownVoids, playedCards } from './game';
import type { SolverPosition } from './solver';

/** Cards whose location is unknown to `me` (could be in any other hand or the kitty). */
export function unknownCards(s: HandState, me: number): Card[] {
  const known = new Set<Card>([...s.hands[me], ...playedCards(s)]);
  // The up card is public; if the dealer took it, it is in the dealer's hand (handled separately).
  known.add(s.upCard);
  if (s.discarded && me === s.dealer) known.add(s.discarded);
  return newDeck().filter((c) => !known.has(c));
}

/** Does the dealer (not me) still hold the up card, as far as everyone knows? */
function dealerHoldsUpCard(s: HandState, me: number): boolean {
  return s.upCardTaken && me !== s.dealer && !playedCards(s).includes(s.upCard);
}

/**
 * Sample full hands for every player consistent with what `me` can see:
 * own hand, played cards, voids shown by failing to follow, and the dealer holding the up card.
 * Optional `bias` lets callers reject unlikely worlds (e.g. inference from bidding).
 */
export function sampleWorld(s: HandState, me: number, rng: Rng, bias?: (hands: Card[][]) => boolean): Card[][] {
  const n = s.rules.numPlayers;
  const voids = knownVoids(s);
  const pool = unknownCards(s, me);
  const holdsUp = dealerHoldsUpCard(s, me);

  const need: number[] = [];
  for (let p = 0; p < n; p++) {
    if (p === me || p === s.sittingOut) need.push(0);
    else need.push(s.hands[p].length - (holdsUp && p === s.dealer ? 1 : 0));
  }
  // During bidding the dealer would add the up card later; nothing special needed then.

  const order = [...Array(n).keys()].filter((p) => need[p] > 0).sort((a, b) => voids[b].size - voids[a].size);

  const attempt = (respectVoids: boolean): Card[][] | null => {
    const shuffled = shuffle(pool, rng);
    const hands: Card[][] = [];
    for (let p = 0; p < n; p++) hands.push([]);
    hands[me] = s.hands[me].slice();
    if (holdsUp) hands[s.dealer].push(s.upCard);
    const used = new Set<Card>();
    for (const p of order) {
      for (const c of shuffled) {
        if (hands[p].length - (holdsUp && p === s.dealer ? 1 : 0) >= need[p]) break;
        if (used.has(c)) continue;
        if (respectVoids && s.trump && voids[p].has(effSuit(c, s.trump))) continue;
        hands[p].push(c);
        used.add(c);
      }
      if (hands[p].length - (holdsUp && p === s.dealer ? 1 : 0) < need[p]) return null;
    }
    return hands;
  };

  let fallback: Card[][] | null = null;
  for (let i = 0; i < 200; i++) {
    const h = attempt(true);
    if (!h) continue;
    if (!bias || bias(h)) return h;
    fallback ??= h;
  }
  return fallback ?? attempt(false)!;
}

/** Build the solver's view of a play-phase position using the given full hands. */
export function toSolverPosition(s: HandState, hands: Card[][]): SolverPosition {
  const n = s.rules.numPlayers;
  const t = currentTrick(s);
  const completed = s.tricks.filter((x) => x.winner !== null).length;
  const active: boolean[] = [];
  const makerSide: boolean[] = [];
  for (let p = 0; p < n; p++) {
    active.push(p !== s.sittingOut);
    makerSide.push(isMakerSide(s, p));
  }
  return {
    hands: hands.map((h, p) => (active[p] ? h.slice() : [])),
    trump: s.trump as Suit,
    trick: t ? t.plays.slice() : [],
    turn: s.turn,
    tricksLeft: 5 - completed,
    makerSide,
    active,
  };
}

/** Maker-side tricks already won. */
export const makerTricksWon = (s: HandState) =>
  s.tricks.filter((t) => t.winner !== null && isMakerSide(s, t.winner)).length;

/** Replace hidden hands in a state with a sampled world (keeps everything else). */
export function withHands(s: HandState, hands: Card[][]): HandState {
  return { ...s, hands: hands.map((h) => h.slice()) };
}

/** Suits a player has shown out of, as a readable list. */
export function voidSummary(s: HandState): Suit[][] {
  return knownVoids(s).map((v) => [...v]);
}
