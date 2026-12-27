// Pegging (the play). A rule-of-thumb player that weighs immediate points against the next
// player's likely reply, and a Monte Carlo analysis that samples the unseen cards and plays the
// rest of the count out with that player for everyone (no one ever sees hidden cards).

import { type Card, type Rng, cardValue, makeRng, newDeck, rankNum, rankOf, shuffle } from '../engine/cards';
import { type CribState, applyAction, playable, sameSide, scoreSlot, slotCount } from '../engine/game';
import { peggingScore, sumPoints } from '../engine/scoring';
import type { BoardMode } from './board';
import { positionSeed } from './discard';

/** Cards player p hasn't seen (could be in other hands, the crib or the stock). */
export function unseenFor(s: CribState, p: number, hand: Card[] = s.dealt[p]): Card[] {
  const seen = new Set<Card>(hand);
  for (const c of s.toPlay[p] ?? []) seen.add(c);
  if (s.starter) seen.add(s.starter);
  for (const pr of s.plays) seen.add(pr.card);
  return newDeck().filter((c) => !seen.has(c));
}

const RANKS = 'A23456789TJQK';

export interface Reply {
  rank: string;
  points: number;
  prob: number;
}

export interface PegOption {
  card: Card;
  immediate: number;
  /** Expected points the next player scores in reply (best reply, probability-weighted). */
  risk: number;
  /** The most dangerous likely reply. */
  worstReply: Reply | null;
  value: number;
}

/** Evaluate each playable card for player p using only p's knowledge. */
export function pegOptions(s: CribState, p: number, mode: BoardMode = 'balanced', hand?: Card[]): PegOption[] {
  const n = s.rules.numPlayers;
  const unseen = unseenFor(s, p, hand);
  const q = (p + 1) % n;
  const qCards = s.toPlay[q]?.length ?? 0;
  const qOpp = !sameSide(s.rules, p, q);
  const riskWeight = mode === 'defense' ? 1.2 : mode === 'offense' ? 0.7 : 0.95;
  return playable(s, p).map((card) => {
    const seq = [...s.seq, card];
    const count = s.count + cardValue(card);
    const immediate = sumPoints(peggingScore(seq));
    // Next player's best reply, assuming each unseen card is equally likely to be in their hand.
    let risk = 0;
    let worstReply: Reply | null = null;
    if (count < 31 && qCards > 0 && unseen.length) {
      const replies: Reply[] = [];
      for (const r of RANKS) {
        const cards = unseen.filter((c) => rankOf(c) === r);
        if (!cards.length || count + cardValue(cards[0]) > 31) continue;
        const pts = sumPoints(peggingScore([...seq, cards[0]]));
        if (!pts) continue;
        const prob = 1 - Math.pow(1 - cards.length / unseen.length, qCards);
        replies.push({ rank: r, points: pts, prob });
      }
      replies.sort((a, b) => b.points - a.points);
      let pNone = 1;
      for (const rp of replies) {
        risk += rp.points * rp.prob * pNone;
        pNone *= 1 - rp.prob;
      }
      worstReply = replies.slice().sort((a, b) => b.points * b.prob - a.points * a.prob)[0] ?? null;
    }
    // Small preferences: hold low cards for later (they make go/31 easier), dump high cards early.
    const v = cardValue(card);
    const keepLow = s.count < 20 && v <= 4 ? -0.15 * (5 - v) : 0;
    const value = immediate - (qOpp ? riskWeight : -0.5) * risk + keepLow;
    return { card, immediate, risk, worstReply, value };
  });
}

export function heuristicPeg(s: CribState, p: number, mode: BoardMode = 'balanced', hand?: Card[]): Card {
  const opts = pegOptions(s, p, mode, hand);
  opts.sort((a, b) => b.value - a.value || cardValue(b.card) - cardValue(a.card));
  return opts[0].card;
}

// ---------- Monte Carlo ----------

/** Sample other players' unplayed cards consistent with what p knows (including "go" constraints). */
export function samplePegWorld(s: CribState, p: number, rng: Rng): Card[][] {
  const n = s.rules.numPlayers;
  const pool = unseenFor(s, p);
  for (let attempt = 0; attempt < 100; attempt++) {
    const sh = shuffle(pool, rng);
    const hands: Card[][] = s.toPlay.map((h, q) => (q === p ? h.slice() : []));
    const used = new Set<Card>();
    let ok = true;
    for (let q = 0; q < n && ok; q++) {
      if (q === p) continue;
      for (const c of sh) {
        if (hands[q].length >= s.toPlay[q].length) break;
        if (used.has(c)) continue;
        // A player who said go in this count holds nothing that fits.
        if (s.saidGo[q] && s.count + cardValue(c) <= 31 && attempt < 99) continue;
        hands[q].push(c);
        used.add(c);
      }
      if (hands[q].length < s.toPlay[q].length) ok = false;
    }
    if (ok) return hands;
  }
  return s.toPlay.map((h) => h.slice());
}

export interface PegAnalysisOption {
  card: Card;
  /** Expected pegging points for my side minus the opponents' for the rest of this play. */
  ev: number;
  mine: number;
  theirs: number;
}

export interface PegAnalysis {
  player: number;
  options: PegAnalysisOption[];
  best: PegAnalysisOption;
  samples: number;
}

function rolloutPegging(s: CribState): CribState {
  let x = s;
  let guard = 0;
  while (x.phase === 'play' && guard++ < 40) x = applyAction(x, { type: 'play', card: heuristicPeg(x, x.turn, 'balanced', x.toPlay[x.turn]) });
  return x;
}

export function analyzePeg(s: CribState, p: number, opts: { samples?: number; seed?: number } = {}): PegAnalysis {
  const rng = makeRng(opts.seed ?? positionSeed(s, p));
  const samples = opts.samples ?? 250;
  const cards = playable(s, p);
  const acc = new Map(cards.map((c) => [c, { mine: 0, theirs: 0 }]));
  const mySlot = scoreSlot(s.rules, p);
  const nOpp = slotCount(s.rules) - 1;
  const before = s.events.length;
  for (let i = 0; i < samples; i++) {
    const world: CribState = { ...s, toPlay: samplePegWorld(s, p, rng) };
    for (const c of cards) {
      const end = rolloutPegging(applyAction(world, { type: 'play', card: c }));
      const a = acc.get(c)!;
      for (const e of end.events.slice(before)) {
        if (e.phase !== 'play') continue;
        if (scoreSlot(s.rules, e.player) === mySlot) a.mine += e.points;
        else a.theirs += e.points / nOpp;
      }
    }
  }
  const options = cards
    .map((card) => {
      const a = acc.get(card)!;
      return { card, mine: a.mine / samples, theirs: a.theirs / samples, ev: (a.mine - a.theirs) / samples };
    })
    .sort((a, b) => b.ev - a.ev);
  return { player: p, options, best: options[0], samples };
}

/** Is a card "safe" to lead (no single card makes 15)? */
export const safeLead = (c: Card) => cardValue(c) <= 4;
export const rankGap = (a: Card, b: Card) => Math.abs(rankNum(a) - rankNum(b));
