// Double-dummy solver: given every player's cards, find the number of tricks the making side
// takes with best play by everyone (alpha-beta minimax with a transposition table).

import { type Card, type Suit, cardPower, effSuit, rankInSuit } from './cards';

export interface SolverPosition {
  /** Hands of all seats (sitting-out seats should be empty and inactive). */
  hands: Card[][];
  trump: Suit;
  /** Cards already played to the current trick. */
  trick: { player: number; card: Card }[];
  /** Whose turn it is. */
  turn: number;
  /** Number of tricks still to be completed, including the current one. */
  tricksLeft: number;
  makerSide: boolean[];
  active: boolean[];
}

interface Ctx {
  hands: Card[][];
  trump: Suit;
  makerSide: boolean[];
  active: boolean[];
  n: number;
  nActive: number;
  trick: { player: number; card: Card }[];
  tt: Map<string, [number, number]>;
  nodes: number;
}

function next(ctx: Ctx, p: number) {
  let q = (p + 1) % ctx.n;
  while (!ctx.active[q]) q = (q + 1) % ctx.n;
  return q;
}

function winnerOf(ctx: Ctx): number {
  const t = ctx.trick;
  const led = effSuit(t[0].card, ctx.trump);
  let best = 0;
  let bp = cardPower(t[0].card, ctx.trump, led);
  for (let i = 1; i < t.length; i++) {
    const pw = cardPower(t[i].card, ctx.trump, led);
    if (pw > bp) {
      bp = pw;
      best = i;
    }
  }
  return t[best].player;
}

/** Legal moves with equivalent cards (touching in rank, no outside card between) collapsed. */
function moves(ctx: Ctx, p: number): Card[] {
  const hand = ctx.hands[p];
  let legal = hand;
  if (ctx.trick.length) {
    const led = effSuit(ctx.trick[0].card, ctx.trump);
    const f = hand.filter((c) => effSuit(c, ctx.trump) === led);
    if (f.length) legal = f;
  }
  if (legal.length <= 1) return legal.slice();
  // Group by effective suit; within a group sort high→low and drop cards equivalent to the previous kept one.
  const bySuit = new Map<Suit, Card[]>();
  for (const c of legal) {
    const s = effSuit(c, ctx.trump);
    let g = bySuit.get(s);
    if (!g) bySuit.set(s, (g = []));
    g.push(c);
  }
  const out: Card[] = [];
  for (const [suit, g] of bySuit) {
    g.sort((a, b) => rankInSuit(b, ctx.trump) - rankInSuit(a, ctx.trump));
    // Ranks held by other players in this suit.
    const others: number[] = [];
    for (let q = 0; q < ctx.n; q++) {
      if (q === p) continue;
      for (const c of ctx.hands[q]) if (effSuit(c, ctx.trump) === suit) others.push(rankInSuit(c, ctx.trump));
    }
    let prev = -1;
    for (const c of g) {
      const r = rankInSuit(c, ctx.trump);
      if (prev >= 0 && !others.some((o) => o < prev && o > r)) {
        prev = r;
        continue; // equivalent to the card above it
      }
      out.push(c);
      prev = r;
    }
  }
  return out;
}

function key(ctx: Ctx, leader: number): string {
  let k = String(leader);
  for (let q = 0; q < ctx.n; q++) {
    if (!ctx.active[q]) continue;
    k += '|' + ctx.hands[q].slice().sort().join('');
  }
  return k;
}

function search(ctx: Ctx, turn: number, tricksLeft: number, alpha: number, beta: number): number {
  ctx.nodes++;
  if (tricksLeft === 0) return 0;
  const atStart = ctx.trick.length === 0;
  let k = '';
  if (atStart) {
    k = key(ctx, turn);
    const e = ctx.tt.get(k);
    if (e) {
      if (e[0] === e[1]) return e[0];
      if (e[0] >= beta) return e[0];
      if (e[1] <= alpha) return e[1];
      alpha = Math.max(alpha, e[0]);
      beta = Math.min(beta, e[1]);
    }
  }
  const a0 = alpha;
  const b0 = beta;
  const maximizing = ctx.makerSide[turn];
  let best = maximizing ? -1 : 99;
  const hand = ctx.hands[turn];
  for (const c of moves(ctx, turn)) {
    const idx = hand.indexOf(c);
    hand.splice(idx, 1);
    ctx.trick.push({ player: turn, card: c });
    let v: number;
    if (ctx.trick.length === ctx.nActive) {
      const w = winnerOf(ctx);
      const won = ctx.makerSide[w] ? 1 : 0;
      const saved = ctx.trick;
      ctx.trick = [];
      v = won + search(ctx, w, tricksLeft - 1, alpha - won, beta - won);
      ctx.trick = saved;
    } else {
      v = search(ctx, next(ctx, turn), tricksLeft, alpha, beta);
    }
    ctx.trick.pop();
    hand.splice(idx, 0, c);
    if (maximizing) {
      if (v > best) best = v;
      if (best > alpha) alpha = best;
    } else {
      if (v < best) best = v;
      if (best < beta) beta = best;
    }
    if (alpha >= beta) break;
  }
  if (atStart) {
    const e = ctx.tt.get(k) ?? [0, tricksLeft];
    if (best <= a0) e[1] = Math.min(e[1], best);
    else if (best >= b0) e[0] = Math.max(e[0], best);
    else {
      e[0] = best;
      e[1] = best;
    }
    ctx.tt.set(k, e);
  }
  return best;
}

function makeCtx(pos: SolverPosition): Ctx {
  return {
    hands: pos.hands.map((h) => h.slice()),
    trump: pos.trump,
    makerSide: pos.makerSide,
    active: pos.active,
    n: pos.hands.length,
    nActive: pos.active.filter(Boolean).length,
    trick: pos.trick.slice(),
    tt: new Map(),
    nodes: 0,
  };
}

/** Maker-side tricks still to be won (from the current position) with perfect play. */
export function solve(pos: SolverPosition): number {
  const ctx = makeCtx(pos);
  return search(ctx, pos.turn, pos.tricksLeft, -1, pos.tricksLeft + 1);
}

/** For each legal card of the player on turn, maker-side tricks still to be won after playing it. */
export function solveMoves(pos: SolverPosition): { card: Card; makerTricks: number }[] {
  const ctx = makeCtx(pos);
  const p = pos.turn;
  const hand = ctx.hands[p];
  let legal = hand.slice();
  if (ctx.trick.length) {
    const led = effSuit(ctx.trick[0].card, ctx.trump);
    const f = hand.filter((c) => effSuit(c, ctx.trump) === led);
    if (f.length) legal = f;
  }
  const out: { card: Card; makerTricks: number }[] = [];
  for (const c of legal) {
    const idx = hand.indexOf(c);
    hand.splice(idx, 1);
    ctx.trick.push({ player: p, card: c });
    let v: number;
    if (ctx.trick.length === ctx.nActive) {
      const w = winnerOf(ctx);
      const won = ctx.makerSide[w] ? 1 : 0;
      const saved = ctx.trick;
      ctx.trick = [];
      v = won + search(ctx, w, pos.tricksLeft - 1, -1, pos.tricksLeft + 1);
      ctx.trick = saved;
    } else v = search(ctx, next(ctx, p), pos.tricksLeft, -1, pos.tricksLeft + 1);
    ctx.trick.pop();
    hand.splice(idx, 0, c);
    out.push({ card: c, makerTricks: v });
  }
  return out;
}
