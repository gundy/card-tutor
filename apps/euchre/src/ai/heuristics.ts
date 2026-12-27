// Rule-of-thumb euchre strategy. Used by the Beginner/Solid bots, for inference from bidding,
// and as the vocabulary for coaching explanations.

import {
  type Card,
  type Rng,
  type Suit,
  SUITS,
  cardPower,
  effSuit,
  isTrump,
  leftSuitOf,
  newDeck,
  offRank,
  rankInSuit,
  rankOf,
  suitOf,
  trumpRank,
} from '../engine/cards';
import {
  type Action,
  type BidAction,
  type HandState,
  activePlayers,
  currentTrick,
  isMakerSide,
  knownVoids,
  legalActions,
  legalCards,
  partnerOf,
  playedCards,
  sameSide,
  trickWinner,
} from '../engine/game';

const TRUMP_VALUE = [0, 1.0, 1.1, 1.3, 1.6, 2.0, 2.5, 3.0]; // index by trumpRank

export interface HandEval {
  suit: Suit;
  total: number;
  trumpCount: number;
  trumpPoints: number;
  offAces: number;
  voids: number;
  upCardAdj: number;
  positionAdj: number;
  notes: string[];
}

/** Raw strength of a hand if `trump` were trump (no up-card or seat adjustments). */
export function rawStrength(hand: Card[], trump: Suit) {
  let trumpPoints = 0;
  let trumpCount = 0;
  let offPoints = 0;
  let offAces = 0;
  const suitCounts: Record<Suit, number> = { S: 0, H: 0, D: 0, C: 0 };
  for (const c of hand) {
    const s = effSuit(c, trump);
    suitCounts[s]++;
    if (s === trump) {
      trumpCount++;
      trumpPoints += TRUMP_VALUE[trumpRank(c, trump)];
    }
  }
  for (const c of hand) {
    const s = effSuit(c, trump);
    if (s === trump) continue;
    if (rankOf(c) === 'A') {
      offAces++;
      // A lone ace is the most likely to cash; long suits get trumped.
      offPoints += suitCounts[s] <= 2 ? 1.0 : 0.7;
    } else if (rankOf(c) === 'K' && hand.includes(`A${s}` as Card)) offPoints += 0.5;
    else if (rankOf(c) === 'K' && suitCounts[s] === 2) offPoints += 0.2;
  }
  let voids = 0;
  if (trumpCount >= 2) {
    for (const s of SUITS) if (s !== trump && suitCounts[s] === 0) voids++;
  }
  const voidPoints = voids * 0.6;
  return { trumpPoints, trumpCount, offPoints, offAces, voids, total: trumpPoints + offPoints + voidPoints };
}

/** Which card the dealer should bury after picking up (heuristic). */
export function chooseDiscard(hand: Card[], trump: Suit): Card {
  const off = hand.filter((c) => !isTrump(c, trump));
  if (!off.length) {
    return hand.slice().sort((a, b) => trumpRank(a, trump) - trumpRank(b, trump))[0];
  }
  const count = (s: Suit) => hand.filter((c) => effSuit(c, trump) === s).length;
  const score = (c: Card) => {
    const s = effSuit(c, trump);
    let v = offRank(c);
    if (rankOf(c) === 'A') v += 10; // keep aces
    if (count(s) === 1 && rankOf(c) !== 'A') v -= 4; // short-suit yourself
    if (rankOf(c) === 'K' && hand.includes(`A${s}` as Card)) v += 2;
    return v;
  };
  return off.slice().sort((a, b) => score(a) - score(b))[0];
}

/** Rough worth of the up card to whoever picks it up. */
const upCardValue = (up: Card) => TRUMP_VALUE[trumpRank(up, suitOf(up))];

export interface BidThresholds {
  order: number;
  alone: number;
}

export function thresholds(s: HandState): BidThresholds {
  switch (s.rules.numPlayers) {
    case 4:
      return { order: 6.0, alone: 10.3 };
    case 3:
      return { order: 7.0, alone: 99 };
    case 2:
      return { order: 5.6, alone: 99 };
  }
}

/** Evaluate naming `suit` as trump for player p, including seat and up-card effects. */
export function evaluateBid(s: HandState, p: number, suit: Suit, round: 1 | 2): HandEval {
  const notes: string[] = [];
  let hand = s.hands[p];
  let upCardAdj = 0;
  let positionAdj = 0;
  const n = s.rules.numPlayers;
  if (round === 1) {
    const uv = upCardValue(s.upCard);
    if (p === s.dealer) {
      const discard = chooseDiscard([...hand, s.upCard], suit);
      hand = [...hand, s.upCard].filter((c) => c !== discard);
      notes.push(`As dealer you'd pick up the ${s.upCard[0] === 'T' ? '10' : s.upCard[0]} and bury a card.`);
    } else if (partnerOf(s.rules, p) === s.dealer) {
      upCardAdj = uv * 0.6;
      notes.push('Ordering up puts the up card in your partner\'s hand, which helps your side.');
    } else {
      upCardAdj = -uv * 0.6;
      notes.push('Ordering up hands the up card to an opponent (the dealer).');
    }
  } else {
    // "Next": the suit the same colour as the turned-down card, favoured for the seat left of the dealer.
    const turned = suitOf(s.upCard);
    if (suit === leftSuitOf(turned)) {
      if ((s.dealer + 1) % n === p) {
        positionAdj += 0.5;
        notes.push('This is "next" (same colour as the turned-down card), a classic call from the seat left of the dealer: the dealer turned it down, so the bowers are less likely to be against you.');
      } else positionAdj += 0.2;
    }
  }
  const raw = rawStrength(hand, suit);
  if (n === 4 && p === s.dealer) positionAdj += 0.3; // dealer gets the last trick lead advantages, partner support
  const total = raw.total + upCardAdj + positionAdj;
  return {
    suit,
    total,
    trumpCount: raw.trumpCount,
    trumpPoints: raw.trumpPoints,
    offAces: raw.offAces,
    voids: raw.voids,
    upCardAdj,
    positionAdj,
    notes,
  };
}

/** Heuristic bid (used by Solid bots and as the default "pass continuation" in analysis). */
export function heuristicBid(s: HandState, noise = 0, rng: Rng = Math.random): BidAction {
  const p = s.turn;
  const th = thresholds(s);
  const jitter = () => (noise ? (rng() - 0.5) * 2 * noise : 0);
  const legal = legalActions(s) as BidAction[];
  const canAlone = legal.some((a) => a.type !== 'pass' && a.alone);
  if (s.phase === 'bid1') {
    const e = evaluateBid(s, p, suitOf(s.upCard), 1);
    const v = e.total + jitter();
    if (canAlone && v >= th.alone && e.trumpCount >= 3) return { type: 'order', alone: true };
    if (v >= th.order) return { type: 'order', alone: false };
    return { type: 'pass' };
  }
  const stuck = !legal.some((a) => a.type === 'pass');
  let best: HandEval | null = null;
  for (const suit of SUITS) {
    if (suit === suitOf(s.upCard)) continue;
    const e = evaluateBid(s, p, suit, 2);
    if (!best || e.total > best.total) best = e;
  }
  const v = best!.total + jitter();
  if (canAlone && v >= th.alone && best!.trumpCount >= 3) return { type: 'call', suit: best!.suit, alone: true };
  if (v >= th.order - 0.2 || stuck) return { type: 'call', suit: best!.suit, alone: false };
  return { type: 'pass' };
}

// ---------- Card play ----------

export interface PlayContext {
  p: number;
  trump: Suit;
  legal: Card[];
  hand: Card[];
  plays: { player: number; card: Card }[];
  led: Suit | null;
  seat: number; // 1 = leading
  last: boolean; // last to play this trick
  winner: number | null;
  winningCard: Card | null;
  partnerWinning: boolean;
  makerSide: boolean;
  isMaker: boolean;
  /** Cards neither in my hand nor played (could be held by others or buried). */
  unseen: Card[];
  unseenTrump: Card[];
  voids: Set<Suit>[];
}

export function playContext(s: HandState, p: number): PlayContext {
  const trump = s.trump!;
  const t = currentTrick(s);
  const plays = t ? t.plays : [];
  const seen = new Set<Card>([...s.hands[p], ...playedCards(s)]);
  if (p === s.dealer && s.discarded) seen.add(s.discarded);
  if (!s.upCardTaken) seen.add(s.upCard);
  const unseen = newDeck().filter((c) => !seen.has(c));
  const winner = plays.length ? trickWinner(plays, trump) : null;
  return {
    p,
    trump,
    legal: legalCards(s, p),
    hand: s.hands[p],
    plays,
    led: plays.length ? effSuit(plays[0].card, trump) : null,
    seat: plays.length + 1,
    last: plays.length === activePlayers(s) - 1,
    winner,
    winningCard: winner === null ? null : plays.find((x) => x.player === winner)!.card,
    partnerWinning: winner !== null && winner !== p && sameSide(s, winner, p),
    makerSide: isMakerSide(s, p),
    isMaker: s.maker === p,
    unseen,
    unseenTrump: unseen.filter((c) => isTrump(c, trump)),
    voids: knownVoids(s),
  };
}

/** Is card c the highest remaining card of its suit (nothing unseen can beat it in that suit)? */
export function isBoss(c: Card, ctx: PlayContext): boolean {
  const s = effSuit(c, ctx.trump);
  const r = rankInSuit(c, ctx.trump);
  return !ctx.unseen.some((u) => effSuit(u, ctx.trump) === s && rankInSuit(u, ctx.trump) > r);
}

const beats = (c: Card, best: Card, ctx: PlayContext) =>
  cardPower(c, ctx.trump, ctx.led!) > cardPower(best, ctx.trump, ctx.led!);

/** The least valuable card to throw away, preferring to shorten side suits and keep trump/aces. */
export function cheapest(cards: Card[], ctx: PlayContext): Card {
  const count = (s: Suit) => ctx.hand.filter((c) => effSuit(c, ctx.trump) === s).length;
  const score = (c: Card) => {
    const s = effSuit(c, ctx.trump);
    if (s === ctx.trump) return 50 + trumpRank(c, ctx.trump);
    let v = offRank(c);
    if (isBoss(c, ctx)) v += 8;
    v += count(s) * 0.5; // throwing from short suits creates voids
    return v;
  };
  return cards.slice().sort((a, b) => score(a) - score(b))[0];
}

const lowestRank = (cards: Card[], trump: Suit) =>
  cards.slice().sort((a, b) => rankInSuit(a, trump) - rankInSuit(b, trump))[0];
const highestRank = (cards: Card[], trump: Suit) =>
  cards.slice().sort((a, b) => rankInSuit(b, trump) - rankInSuit(a, trump))[0];

export interface HeuristicPlay {
  card: Card;
  rule: string;
}

export function heuristicPlay(s: HandState, p: number): HeuristicPlay {
  const ctx = playContext(s, p);
  const { legal, trump } = ctx;
  if (legal.length === 1) return { card: legal[0], rule: 'Only legal card.' };
  const myTrump = legal.filter((c) => isTrump(c, trump));

  if (ctx.seat === 1) {
    // ---- Leading ----
    const opponentsMayHaveTrump = ctx.unseenTrump.length > 0;
    if (ctx.makerSide && myTrump.length) {
      const top = highestRank(myTrump, trump);
      if (isBoss(top, ctx) && opponentsMayHaveTrump)
        return { card: top, rule: 'Your side made trump and you hold the highest trump left: lead it to pull the opponents\' trump.' };
      if (ctx.isMaker && myTrump.length >= 2 && opponentsMayHaveTrump)
        return { card: lowestRank(myTrump, trump), rule: 'As maker with length in trump, lead trump to draw out the opponents\' trump so your side-suit winners survive.' };
      if (!ctx.isMaker && s.rules.numPlayers === 4 && opponentsMayHaveTrump && myTrump.length >= 1 && ctx.plays.length === 0 && s.tricks.length === 1)
        return { card: highestRank(myTrump, trump), rule: 'Your partner called trump: leading trump back to them helps pull the opponents\' trump.' };
    }
    const aces = legal.filter((c) => !isTrump(c, trump) && isBoss(c, ctx));
    if (aces.length) {
      // Prefer the boss card in the suit where it's least likely to be trumped (more cards unseen in suit).
      const pick = aces.sort(
        (a, b) =>
          ctx.unseen.filter((u) => effSuit(u, trump) === effSuit(b, trump)).length -
          ctx.unseen.filter((u) => effSuit(u, trump) === effSuit(a, trump)).length,
      )[0];
      return { card: pick, rule: 'Cash a side-suit winner (the highest card left in its suit) before someone runs out and can trump it.' };
    }
    if (ctx.makerSide && myTrump.length && myTrump.length === legal.length)
      return { card: highestRank(myTrump, trump), rule: 'Only trump left: lead your best.' };
    if (!ctx.makerSide) {
      const off = legal.filter((c) => !isTrump(c, trump));
      if (off.length) {
        // Defender: lead from a short suit, low.
        return { card: cheapest(off, ctx), rule: 'On defence, avoid leading trump into the makers; lead a low side card (from a short suit if possible) and let your side trump in later.' };
      }
    }
    return { card: cheapest(legal, ctx), rule: 'No clear winner to lead; lead your least useful card.' };
  }

  // ---- Following ----
  const best = ctx.winningCard!;
  const winners = legal.filter((c) => beats(c, best, ctx));
  const following = effSuit(legal[0], trump) === ctx.led;

  if (ctx.partnerWinning) {
    const partnerSafe = ctx.last || isBoss(best, ctx);
    if (partnerSafe || !winners.length)
      return { card: cheapest(legal, ctx), rule: 'Your partner is winning this trick: don\'t waste a good card, throw your lowest.' };
    // Partner's card may be overtaken; only take over with a sure winner if it's cheap.
    const sure = winners.filter((c) => isBoss(c, ctx));
    if (sure.length && following && !isTrump(sure[0], trump))
      return { card: lowestRank(sure, trump), rule: 'Partner is winning, but with a card that can still be beaten; you hold the boss card of the suit, so secure the trick.' };
    return { card: cheapest(legal, ctx), rule: 'Your partner is winning; play low and let them take it.' };
  }

  if (!winners.length) return { card: cheapest(legal, ctx), rule: 'You can\'t win this trick, so throw off your least useful card (keep trump and winners).' };

  if (ctx.last) return { card: lowestRank(winners, trump), rule: 'Last to play: win as cheaply as possible.' };

  const sureWinners = winners.filter((c) => isBoss(c, ctx));
  if (!following) {
    // Trumping in.
    const t = lowestRank(winners, trump);
    return { card: t, rule: 'You are out of the led suit: trump in with your lowest trump that wins.' };
  }
  if (ctx.seat === 2 && !sureWinners.length)
    return { card: cheapest(legal, ctx), rule: '"Second hand low": your card can still be beaten by players after you, so hold it back.' };
  if (sureWinners.length) return { card: lowestRank(sureWinners, trump), rule: 'Win the trick with the cheapest card nobody can beat.' };
  return { card: highestRank(winners, trump), rule: '"Third hand high": play your highest to force out the opponents\' best card.' };
}

/** Solid/Beginner bot action. */
export function heuristicAction(s: HandState, level: 'beginner' | 'solid', rng: Rng = Math.random): Action {
  const noisy = level === 'beginner';
  if (s.phase === 'bid1' || s.phase === 'bid2') return heuristicBid(s, noisy ? 1.6 : 0, rng);
  if (s.phase === 'discard') {
    if (noisy && rng() < 0.3) {
      const h = s.hands[s.turn];
      return { type: 'discard', card: h[Math.floor(rng() * h.length)] };
    }
    return { type: 'discard', card: chooseDiscard(s.hands[s.turn], s.trump!) };
  }
  if (noisy && rng() < 0.3) {
    const l = legalCards(s, s.turn);
    return { type: 'play', card: l[Math.floor(rng() * l.length)] };
  }
  return { type: 'play', card: heuristicPlay(s, s.turn).card };
}
