// Monte Carlo analysis: sample hidden cards consistent with what a player knows (including
// inferences from the bidding), solve each sample double-dummy, and average the results.

import { type Card, type Rng, SUITS, makeRng, suitOf } from '../engine/cards';
import { type Grade, GRADE_LABEL, gradeLoss } from '@tutor/ui';
import {
  type Action,
  type HandState,
  type Phase,
  applyAction,
  describeAction,
  isMakerSide,
  legalActions,
  makerPoints,
  sameAction,
} from '../engine/game';
import { makerTricksWon, sampleWorld, toSolverPosition, withHands } from '../engine/knowledge';
import { solve, solveMoves } from '../engine/solver';
import { chooseDiscard, evaluateBid, heuristicBid, heuristicPlay, thresholds } from './heuristics';

export interface OptionStat {
  action: Action;
  label: string;
  /** Average net points for the analysing player's side (their gain minus opponents'). */
  ev: number;
  /** Chance the makers take 3+ tricks (only meaningful once/if a contract exists). */
  pMake: number;
  pMarch: number;
  pEuchre: number;
  /** Average tricks the analysing player's side takes in the hand. */
  myTricks: number;
  /** For bidding "pass": how often nobody names trump. */
  pPassOut?: number;
  /**
   * Standard error of (best option − this option), from the paired samples (every option is
   * scored on the same deals). Gaps within about two of these are sampling noise, not real.
   */
  se: number;
  /** Per-sample net points (internal; removed before the analysis is returned). */
  vals?: number[];
}

export interface Analysis {
  player: number;
  phase: Phase;
  options: OptionStat[];
  best: OptionStat;
  samples: number;
}

/** Net points for player `me` given a finished contract with `makerTricks` total maker tricks. */
function netPoints(s: HandState, me: number, makerTricks: number): number {
  const pts = makerPoints(makerTricks, s.alone);
  const mine = isMakerSide(s, me);
  if (pts > 0) return mine ? pts : -pts;
  // Euchre: defenders score 2.
  return mine ? -2 : 2;
}

/**
 * Reject sampled worlds that contradict the bidding so far:
 * players who passed shouldn't hold a hand that would clearly have bid,
 * and an opposing maker should hold a hand worth calling.
 */
function biddingBias(s: HandState, me: number): ((hands: Card[][]) => boolean) | undefined {
  if (!s.bids.length) return undefined;
  const th = thresholds(s);
  return (hands) => {
    // Rebuild each player's hand as dealt, for evaluation.
    const played = new Map<number, Card[]>();
    for (const t of s.tricks) for (const pc of t.plays) {
      if (!played.has(pc.player)) played.set(pc.player, []);
      played.get(pc.player)!.push(pc.card);
    }
    for (const b of s.bids) {
      const q = b.player;
      if (q === me || q === s.sittingOut) continue;
      if (q === s.dealer && s.upCardTaken) continue; // dealer's hand changed by the pickup; skip
      const dealt = [...hands[q], ...(played.get(q) ?? [])];
      if (dealt.length !== 5) continue;
      const probe: HandState = { ...s, hands: s.hands.map((h, i) => (i === q ? dealt : h)) };
      if (b.action.type === 'pass') {
        if (b.round === 1) {
          if (evaluateBid(probe, q, suitOf(s.upCard), 1).total > th.order + 1.2) return false;
        } else {
          for (const suit of SUITS) {
            if (suit === suitOf(s.upCard)) continue;
            if (evaluateBid(probe, q, suit, 2).total > th.order + 1.2) return false;
          }
        }
      } else if (s.trump && q === s.maker) {
        const e = evaluateBid(probe, q, s.trump, b.round);
        if (e.total < th.order - 2 || e.trumpCount === 0) return false;
      }
    }
    return true;
  };
}

/** Finish any remaining bidding/discard with heuristic players; returns a play-phase or passed-out state. */
function playOutBidding(s: HandState): HandState {
  let st = s;
  let guard = 0;
  while ((st.phase === 'bid1' || st.phase === 'bid2' || st.phase === 'discard') && guard++ < 20) {
    if (st.phase === 'discard') st = applyAction(st, { type: 'discard', card: chooseDiscard(st.hands[st.turn], st.trump!) });
    else st = applyAction(st, heuristicBid(st));
  }
  return st;
}

/**
 * How a sampled deal is finished after the decision being analysed:
 * - 'dd': double-dummy (everyone plays perfectly as if all cards were visible; fast, but
 *   assumes future guesses always come out right).
 * - 'heuristic': everyone continues with the rule-of-thumb player, using only their own knowledge.
 * - 'nested': everyone continues by running a small Monte Carlo analysis of their own,
 *   from their own seat (no one sees hidden cards at any point).
 */
export type Evaluator = 'dd' | 'heuristic' | 'nested';

let currentEvaluator: Evaluator = 'dd';
let nestedSamples = 6;

/** Play a fully known deal (play phase) to the end with honest players; returns maker tricks. */
function rollout(st: HandState): number {
  let x = st;
  while (x.phase === 'play') {
    let card: Card;
    if (currentEvaluator === 'heuristic' || legalActions(x).length === 1) {
      card = heuristicPlay(x, x.turn).card;
    } else {
      const saved = currentEvaluator;
      currentEvaluator = 'dd';
      card = (analyze(x, { samples: nestedSamples, seed: 1 }).best.action as { card: Card }).card;
      currentEvaluator = saved;
    }
    x = applyAction(x, { type: 'play', card });
  }
  return makerTricksWon(x);
}

function solveFromStart(st: HandState): number {
  if (currentEvaluator !== 'dd') return rollout(st);
  return makerTricksWon(st) + solve(toSolverPosition(st, st.hands));
}

interface Acc {
  ev: number;
  make: number;
  march: number;
  euchre: number;
  myTricks: number;
  passOut: number;
  contracts: number;
  vals: number[];
}
const newAcc = (): Acc => ({ ev: 0, make: 0, march: 0, euchre: 0, myTricks: 0, passOut: 0, contracts: 0, vals: [] });

function record(acc: Acc, st: HandState, me: number, makerTricks: number) {
  const pts = netPoints(st, me, makerTricks);
  acc.ev += pts;
  acc.vals.push(pts);
  acc.contracts++;
  if (makerTricks >= 3) acc.make++;
  if (makerTricks === 5) acc.march++;
  if (makerTricks < 3) acc.euchre++;
  acc.myTricks += isMakerSide(st, me) ? makerTricks : 5 - makerTricks;
}

function finish(action: Action, label: string, acc: Acc, samples: number): OptionStat {
  const c = Math.max(acc.contracts, 1);
  return {
    action,
    label,
    ev: acc.ev / samples,
    pMake: acc.make / c,
    pMarch: acc.march / c,
    pEuchre: acc.euchre / c,
    myTricks: acc.myTricks / c,
    pPassOut: acc.passOut / samples,
    se: 0,
    vals: acc.vals,
  };
}

/** Samples used for coaching, so hints, grades, reviews and drills all agree. */
export const COACH_SAMPLES = { play: 150, other: 70 };
export const coachSamples = (s: HandState) => (s.phase === 'play' ? COACH_SAMPLES.play : COACH_SAMPLES.other);

/** A seed derived from the position, so analysing the same position twice gives the same answer. */
export function positionSeed(s: HandState): number {
  const key = JSON.stringify([s.dealer, s.hands, s.upCard, s.phase, s.turn, s.bids, s.trump, s.tricks, s.discarded]);
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export interface AnalyzeOptions {
  samples?: number;
  seed?: number;
  evaluator?: Evaluator;
  /** Samples per decision inside 'nested' rollouts. */
  innerSamples?: number;
}

export function analyze(s: HandState, opts: AnalyzeOptions = {}): Analysis {
  if (opts.evaluator && opts.evaluator !== currentEvaluator) {
    const saved = [currentEvaluator, nestedSamples] as const;
    currentEvaluator = opts.evaluator;
    nestedSamples = opts.innerSamples ?? nestedSamples;
    try {
      return analyze(s, { ...opts, evaluator: undefined });
    } finally {
      [currentEvaluator, nestedSamples] = saved;
    }
  }
  const me = s.turn;
  const rng: Rng = makeRng(opts.seed ?? positionSeed(s));
  const actions = legalActions(s);
  const bias = biddingBias(s, me);

  if (s.phase === 'play') {
    const samples = opts.samples ?? 80;
    const accs = new Map<Card, Acc>();
    for (const a of actions) accs.set((a as { card: Card }).card, newAcc());
    const won = makerTricksWon(s);
    for (let i = 0; i < samples; i++) {
      const world = sampleWorld(s, me, rng, bias);
      if (currentEvaluator === 'dd') {
        const res = solveMoves(toSolverPosition(s, world));
        for (const r of res) record(accs.get(r.card)!, s, me, won + r.makerTricks);
      } else {
        for (const a of actions) record(accs.get((a as { card: Card }).card)!, s, me, rollout(applyAction(withHands(s, world), a)));
      }
    }
    return pack(s, me, actions.map((a) => finish(a, describeAction(a, s), accs.get((a as { card: Card }).card)!, samples)), samples);
  }

  if (s.phase === 'discard') {
    const samples = opts.samples ?? 40;
    const out: OptionStat[] = [];
    // Worlds are the same for each discard choice (others' hands don't depend on it).
    const worlds: Card[][][] = [];
    for (let i = 0; i < samples; i++) worlds.push(sampleWorld(s, me, rng, bias));
    for (const a of actions) {
      const acc = newAcc();
      for (const w of worlds) {
        const st = applyAction(withHands(s, w), a);
        record(acc, st, me, solveFromStart(st));
      }
      out.push(finish(a, describeAction(a, s), acc, samples));
    }
    return pack(s, me, out, samples);
  }

  if (s.phase === 'bid1' || s.phase === 'bid2') {
    const samples = opts.samples ?? 40;
    const accs = actions.map(() => newAcc());
    for (let i = 0; i < samples; i++) {
      const world = withHands(s, sampleWorld(s, me, rng, bias));
      actions.forEach((a, k) => {
        let st = applyAction(world, a);
        st = playOutBidding(st);
        if (st.phase === 'passedOut') {
          accs[k].passOut++;
          accs[k].vals.push(0);
          return;
        }
        record(accs[k], st, me, solveFromStart(st));
      });
    }
    return pack(s, me, actions.map((a, k) => finish(a, describeAction(a, s), accs[k], samples)), samples);
  }

  throw new Error(`Nothing to analyse in phase ${s.phase}`);
}

function pack(s: HandState, me: number, options: OptionStat[], samples: number): Analysis {
  const sorted = options.slice().sort((a, b) => b.ev - a.ev);
  const best = sorted[0].vals ?? [];
  for (const o of sorted) {
    const v = o.vals ?? [];
    const n = Math.min(v.length, best.length);
    if (o !== sorted[0] && n > 1) {
      let mean = 0;
      for (let i = 0; i < n; i++) mean += best[i] - v[i];
      mean /= n;
      let ss = 0;
      for (let i = 0; i < n; i++) ss += (best[i] - v[i] - mean) ** 2;
      o.se = Math.sqrt(ss / (n - 1) / n);
    }
    delete o.vals;
  }
  return { player: me, phase: s.phase, options: sorted, best: sorted[0], samples };
}

export function statFor(an: Analysis, a: Action): OptionStat | undefined {
  return an.options.find((o) => sameAction(o.action, a));
}

/** Smallest gap treated as real: at least 0.04 points, and at least two standard errors. */
export const noiseMargin = (o: OptionStat) => Math.max(0.04, 2 * o.se);

/** Is this option statistically tied with the best? */
export const tiedWithBest = (an: Analysis, o: OptionStat) => an.best.ev - o.ev <= noiseMargin(o);

/** How costly a choice was relative to the best option (thresholds in points per hand). */
export function gradeChoice(an: Analysis, a: Action): { grade: Grade; loss: number; tie: boolean } {
  const st = statFor(an, a);
  if (!st) return { grade: 'best', loss: 0, tie: false };
  const loss = Math.max(0, an.best.ev - st.ev);
  // Differences within the sampling noise count as equal to the best.
  if (tiedWithBest(an, st)) return { grade: 'best', loss: 0, tie: st !== an.best };
  return { grade: gradeLoss(loss, [0.04, 0.15, 0.35, 0.7]), loss, tie: false };
}

export { GRADE_LABEL };
export type { Grade };
