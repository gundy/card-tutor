// Card primitives for a 24-card euchre deck (9 through Ace in four suits), built on @tutor/cards.
// A card is a two-character string: rank + suit, e.g. "JS" (jack of spades), "TH" (ten of hearts).

export type { Suit, Rng } from '@tutor/cards';
export { SUITS, SUIT_NAME, SUIT_SYMBOL, isRed, makeRng, shuffle, cardLabel } from '@tutor/cards';
import { type Suit, SUITS, isRed, cardLabel } from '@tutor/cards';
import { RANKS_EUCHRE } from './ranks';
export type { Rank, Card } from './ranks';
import type { Card, Rank } from './ranks';
export const RANKS = RANKS_EUCHRE;
export const RANK_NAME: Record<Rank, string> = { '9': '9', T: '10', J: 'J', Q: 'Q', K: 'K', A: 'A' };
const RANK_WORD: Record<Rank, string> = { '9': 'nine', T: 'ten', J: 'jack', Q: 'queen', K: 'king', A: 'ace' };

export const suitOf = (c: Card): Suit => c[1] as Suit;
export const rankOf = (c: Card): Rank => c[0] as Rank;

const LEFT: Record<Suit, Suit> = { S: 'C', C: 'S', H: 'D', D: 'H' };
/** The suit of the same colour as trump (its jack becomes the left bower). */
export const leftSuitOf = (trump: Suit): Suit => LEFT[trump];

export const isRight = (c: Card, trump: Suit) => c === `J${trump}`;
export const isLeft = (c: Card, trump: Suit) => c === `J${LEFT[trump]}`;
export const isBower = (c: Card, trump: Suit) => isRight(c, trump) || isLeft(c, trump);

/** The suit a card actually belongs to once trump is known (the left bower counts as trump). */
export function effSuit(c: Card, trump: Suit | null): Suit {
  if (trump && isLeft(c, trump)) return trump;
  return suitOf(c);
}

export const isTrump = (c: Card, trump: Suit | null) => trump !== null && effSuit(c, trump) === trump;

const OFF_RANK: Record<Rank, number> = { '9': 1, T: 2, J: 3, Q: 4, K: 5, A: 6 };
const TRUMP_RANK: Record<Rank, number> = { '9': 1, T: 2, Q: 3, K: 4, A: 5, J: 0 };

/** Rank within a trump suit: right 7, left 6, A 5, K 4, Q 3, 10 2, 9 1. 0 if not trump. */
export function trumpRank(c: Card, trump: Suit): number {
  if (isRight(c, trump)) return 7;
  if (isLeft(c, trump)) return 6;
  if (suitOf(c) !== trump) return 0;
  return TRUMP_RANK[rankOf(c)];
}

/** Rank within its (non-trump) suit: A 6 … 9 1. */
export const offRank = (c: Card) => OFF_RANK[rankOf(c)];

/** Rank of a card within its effective suit (higher is better). */
export function rankInSuit(c: Card, trump: Suit): number {
  return isTrump(c, trump) ? trumpRank(c, trump) : offRank(c);
}

/** Strength of a card in a trick: trumps beat everything, then cards of the led suit, others 0. */
export function cardPower(c: Card, trump: Suit, led: Suit): number {
  const s = effSuit(c, trump);
  if (s === trump) return 100 + trumpRank(c, trump);
  if (s === led) return offRank(c);
  return 0;
}

export function newDeck(): Card[] {
  const deck: Card[] = [];
  for (const s of SUITS) for (const r of RANKS) deck.push(`${r}${s}` as Card);
  return deck;
}

/** Descriptive name, aware of bowers once trump is known. */
export function cardName(c: Card, trump: Suit | null = null): string {
  if (trump && isRight(c, trump)) return `${cardLabel(c)} (right bower)`;
  if (trump && isLeft(c, trump)) return `${cardLabel(c)} (left bower)`;
  return cardLabel(c);
}

export const rankWord = (c: Card) => RANK_WORD[rankOf(c)];

/** Sort for display: trump first (high to low), then other suits alternating colour, high to low. */
export function sortHand(hand: Card[], trump: Suit | null): Card[] {
  const order: Suit[] = trump
    ? [trump, ...(isRed(trump) ? ['S', 'D', 'C', 'H'] : ['H', 'S', 'D', 'C']).filter((s) => s !== trump) as Suit[]]
    : ['S', 'H', 'C', 'D'];
  return hand.slice().sort((a, b) => {
    const sa = order.indexOf(effSuit(a, trump));
    const sb = order.indexOf(effSuit(b, trump));
    if (sa !== sb) return sa - sb;
    const ra = trump ? rankInSuit(a, trump) : offRank(a);
    const rb = trump ? rankInSuit(b, trump) : offRank(b);
    return rb - ra;
  });
}

/** All cards of a given effective suit, high to low, among those given. */
export function cardsOfSuit(cards: Card[], suit: Suit, trump: Suit): Card[] {
  return cards.filter((c) => effSuit(c, trump) === suit).sort((a, b) => rankInSuit(b, trump) - rankInSuit(a, trump));
}

/** Every card that would be in the given effective suit, high to low. */
export function fullSuit(suit: Suit, trump: Suit): Card[] {
  return cardsOfSuit(newDeck(), suit, trump);
}
