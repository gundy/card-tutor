// Cribbage uses the full 52-card deck. Cards are two-character codes from @tutor/cards ("5H", "TC", "JD").
import { type StdRank, type Suit, STD_RANKS, SUITS } from '@tutor/cards';

export type { Suit, Rng } from '@tutor/cards';
export { SUITS, SUIT_NAME, SUIT_SYMBOL, cardLabel, makeRng, shuffle, combinations, isRed } from '@tutor/cards';

export type Rank = StdRank;
export type Card = `${Rank}${Suit}`;

export const suitOf = (c: Card) => c[1] as Suit;
export const rankOf = (c: Card) => c[0] as Rank;

/** Order for runs: A=1 … K=13. */
export const rankNum = (c: Card) => STD_RANKS.indexOf(rankOf(c)) + 1;
/** Counting value: A=1, 2–9 face value, 10/J/Q/K = 10. */
export const cardValue = (c: Card) => Math.min(rankNum(c), 10);

export function newDeck(): Card[] {
  const d: Card[] = [];
  for (const s of SUITS) for (const r of STD_RANKS) d.push(`${r}${s}` as Card);
  return d;
}

/** Display order: by rank, then suit. */
export const sortCards = (cards: Card[]) =>
  cards.slice().sort((a, b) => rankNum(a) - rankNum(b) || SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b)));
