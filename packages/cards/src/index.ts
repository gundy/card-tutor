// Shared playing-card primitives. A card is a two-character string: rank character + suit
// character, e.g. "JS" (jack of spades), "TH" (ten of hearts), "5D". Each game defines which
// ranks its deck uses.

export type Suit = 'S' | 'H' | 'D' | 'C';
export type StdRank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'T' | 'J' | 'Q' | 'K';

export const SUITS: Suit[] = ['S', 'H', 'D', 'C'];
export const STD_RANKS: StdRank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];

export const SUIT_NAME: Record<Suit, string> = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' };
export const SUIT_SYMBOL: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const isRed = (s: Suit) => s === 'H' || s === 'D';

/** Display text for a rank character ("T" → "10"). */
export const rankLabel = (r: string) => (r === 'T' ? '10' : r);

const RANK_WORDS: Record<string, string> = {
  A: 'ace', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven',
  '8': 'eight', '9': 'nine', T: 'ten', J: 'jack', Q: 'queen', K: 'king',
};
export const rankWord = (r: string) => RANK_WORDS[r] ?? r;

export const cardSuit = (c: string) => c[1] as Suit;
export const cardRank = (c: string) => c[0];

/** Short label like "J♥" or "10♣". */
export const cardLabel = (c: string) => `${rankLabel(c[0])}${SUIT_SYMBOL[c[1] as Suit]}`;

export type Rng = () => number;

/** Deterministic PRNG (mulberry32) so deals can be replayed. */
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: readonly T[], rng: Rng = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** All k-element combinations of arr (in order). */
export function combinations<T>(arr: readonly T[], k: number): T[][] {
  const out: T[][] = [];
  const pick: T[] = [];
  const rec = (start: number) => {
    if (pick.length === k) {
      out.push(pick.slice());
      return;
    }
    for (let i = start; i <= arr.length - (k - pick.length); i++) {
      pick.push(arr[i]);
      rec(i + 1);
      pick.pop();
    }
  };
  rec(0);
  return out;
}
