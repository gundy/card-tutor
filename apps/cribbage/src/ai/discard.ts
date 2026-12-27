// Discard analysis: for every way of splitting the deal into keep/throw, the expected hand value
// (exact, over every possible starter) and expected crib value (sampled), using only the
// player's own cards.

import { type Card, type Rng, cardValue, combinations, makeRng, newDeck, rankNum, rankOf, shuffle, suitOf } from '../engine/cards';
import { type CribState, discardCount, sameSide } from '../engine/game';
import { scoreHand } from '../engine/scoring';
import { boardPosition } from './board';

/** Seed from the position, so analysing the same position twice gives the same answer. */
export function positionSeed(s: CribState, p: number): number {
  return hashKey(JSON.stringify([p, s.dealer, s.scores, s.hands, s.toPlay, s.plays, s.starter, s.discards[p]]));
}

function hashKey(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export interface DiscardOption {
  discard: Card[];
  keep: Card[];
  /** Points in the 4 kept cards before the cut. */
  handNow: number;
  handEV: number;
  /** Probability distribution of hand points (index = points). */
  handDist: number[];
  /** Expected crib points (positive number; whose crib is in `myCrib`). */
  cribEV: number;
  myCrib: boolean;
  /** handEV ± crib, the usual measure. */
  net: number;
  /** Chance the hand alone reaches what's needed this hand (endgame only). */
  pReach?: number;
  /** Value used for ranking (net normally; pReach-weighted in the endgame). */
  score: number;
}

export interface DiscardAnalysis {
  player: number;
  options: DiscardOption[];
  best: DiscardOption;
  endgameNeed: number | null;
  cribWeight: number;
}

/** Typical pegging points per hand, used for endgame "need" estimates. */
const PEG_ESTIMATE: Record<number, number> = { 2: 3, 3: 2.5, 4: 2.5 };

export function analyzeDiscard(s: CribState, p: number, opts: { samples?: number; seed?: number } = {}): DiscardAnalysis {
  // Seed from the player's own cards only, so the choice doesn't depend on anything they can't see.
  const rng: Rng = makeRng(opts.seed ?? hashKey(JSON.stringify([p, s.dealer, s.scores, s.hands[p]])));
  const hand = s.hands[p];
  const k = discardCount(s.rules);
  const pool = newDeck().filter((c) => !hand.includes(c));
  const n = s.rules.numPlayers;
  const othersToCrib = n === 2 ? 2 : n === 3 ? 3 : 3; // 3p: two other players' discards + the dealt crib card
  const myCrib = sameSide(s.rules, p, s.dealer);
  // In 3-player, a point to the dealer helps one of two opponents: count it at half.
  const cribWeight = myCrib ? 1 : n === 3 ? 0.5 : 1;
  const samples = opts.samples ?? 400;
  // Common random numbers: the same starter/others for every option.
  const draws: Card[][] = [];
  for (let i = 0; i < samples; i++) draws.push(shuffle(pool, rng).slice(0, 1 + othersToCrib));

  const board = boardPosition(s, p);
  const need = board.need - PEG_ESTIMATE[n];
  const endgame = board.need <= 29 && board.countsFirst ? Math.max(need, 0) : null;

  const options: DiscardOption[] = combinations(hand, k).map((discard) => {
    const keep = hand.filter((c) => !discard.includes(c));
    const dist: number[] = new Array(30).fill(0);
    let sum = 0;
    for (const st of pool) {
      const v = scoreHand(keep, st).total;
      dist[v]++;
      sum += v;
    }
    const handDist = dist.map((x) => x / pool.length);
    let crib = 0;
    for (const d of draws) {
      const starter = d[0];
      const others = d.slice(1);
      // Starter can't be one of my kept cards (it's from the pool) — draws exclude my hand.
      crib += scoreHand([...discard, ...others], starter, true).total;
    }
    const cribEV = crib / samples;
    const handEV = sum / pool.length;
    const net = handEV + (myCrib ? cribEV : -cribEV * cribWeight);
    const pReach = endgame !== null ? handDist.reduce((a, x, i) => (i >= endgame ? a + x : a), 0) : undefined;
    const score = pReach !== undefined ? pReach * 20 + net * 0.05 : net;
    return { discard, keep, handNow: scoreHand(keep, null).total, handEV, handDist, cribEV, myCrib, net, pReach, score };
  });
  options.sort((a, b) => b.score - a.score);
  return { player: p, options, best: options[0], endgameNeed: endgame, cribWeight };
}

/** Cheap discard for weaker bots: best guaranteed points in the kept cards, plus simple crib rules. */
export function simpleDiscard(s: CribState, p: number, rng: Rng, careless: boolean): Card[] {
  const hand = s.hands[p];
  const k = discardCount(s.rules);
  const myCrib = sameSide(s.rules, p, s.dealer);
  const scored = combinations(hand, k).map((discard) => {
    const keep = hand.filter((c) => !discard.includes(c));
    let v = scoreHand(keep, null).total + keep.filter((c) => rankOf(c) === '5').length * 0.8;
    const t = throwFeatures(discard);
    const cribish = t.five * 1.5 + (t.pair ? 2 : 0) + (t.fifteen ? 2 : 0) + (t.touching ? 1 : 0);
    v += myCrib ? cribish * 0.6 : -cribish * 0.6;
    if (careless) v += (rng() - 0.5) * 6;
    return { discard, v };
  });
  scored.sort((a, b) => b.v - a.v);
  return scored[0].discard;
}

export function throwFeatures(cards: Card[]) {
  const five = cards.filter((c) => rankOf(c) === '5').length;
  const pair = cards.length === 2 && rankOf(cards[0]) === rankOf(cards[1]);
  const fifteen = cards.length === 2 && cardValue(cards[0]) + cardValue(cards[1]) === 15;
  const gap = cards.length === 2 ? Math.abs(rankNum(cards[0]) - rankNum(cards[1])) : 99;
  const suited = cards.length === 2 && suitOf(cards[0]) === suitOf(cards[1]);
  return { five, pair, fifteen, touching: gap === 1, twoApart: gap === 2, gap, suited, jack: cards.some((c) => rankOf(c) === 'J') };
}
