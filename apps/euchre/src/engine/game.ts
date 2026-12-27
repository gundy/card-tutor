import {
  type Card,
  type Rng,
  type Suit,
  SUITS,
  cardPower,
  effSuit,
  newDeck,
  shuffle,
  suitOf,
} from './cards';

export type NumPlayers = 2 | 3 | 4;

export interface Rules {
  numPlayers: NumPlayers;
  /** Dealer must name trump if everyone passes twice. */
  stickDealer: boolean;
  /** Going alone (4-player only). */
  allowLoner: boolean;
  /** Points needed to win the game. */
  target: number;
}

export const DEFAULT_RULES: Rules = { numPlayers: 4, stickDealer: false, allowLoner: true, target: 10 };

export type Phase = 'bid1' | 'discard' | 'bid2' | 'play' | 'handOver' | 'passedOut';

export type BidAction =
  | { type: 'pass' }
  | { type: 'order'; alone: boolean }
  | { type: 'call'; suit: Suit; alone: boolean };

export type Action = BidAction | { type: 'discard'; card: Card } | { type: 'play'; card: Card };

export interface PlayedCard {
  player: number;
  card: Card;
}

export interface Trick {
  leader: number;
  plays: PlayedCard[];
  winner: number | null;
}

export interface BidRecord {
  player: number;
  round: 1 | 2;
  action: BidAction;
}

export interface HandState {
  rules: Rules;
  dealer: number;
  hands: Card[][];
  /** Hands as dealt (before the dealer picked up), for review. */
  dealtHands: Card[][];
  upCard: Card;
  /** Undealt cards other than the up card. */
  kitty: Card[];
  phase: Phase;
  turn: number;
  bids: BidRecord[];
  trump: Suit | null;
  maker: number | null;
  alone: boolean;
  sittingOut: number | null;
  upCardTaken: boolean;
  discarded: Card | null;
  tricks: Trick[];
}

export const partnerOf = (rules: Rules, p: number): number | null => (rules.numPlayers === 4 ? (p + 2) % 4 : null);

/** Index into the score array for player p (teams in 4-player, individuals otherwise). */
export const scoreIndex = (rules: Rules, p: number) => (rules.numPlayers === 4 ? p % 2 : p);
export const scoreSlots = (rules: Rules) => (rules.numPlayers === 4 ? 2 : rules.numPlayers);

/** Is player p on the side that named trump? */
export function isMakerSide(s: HandState, p: number): boolean {
  if (s.maker === null) return false;
  if (s.rules.numPlayers === 4) return p % 2 === s.maker % 2;
  return p === s.maker;
}

/** Are a and b on the same side for this hand? (In 3-player, the two defenders cooperate.) */
export function sameSide(s: HandState, a: number, b: number): boolean {
  if (a === b) return true;
  if (s.rules.numPlayers === 4) return a % 2 === b % 2;
  if (s.maker === null) return false;
  return isMakerSide(s, a) === isMakerSide(s, b);
}

export function nextPlayer(s: HandState, p: number): number {
  const n = s.rules.numPlayers;
  let q = (p + 1) % n;
  if (q === s.sittingOut) q = (q + 1) % n;
  return q;
}

export const activePlayers = (s: HandState) => s.rules.numPlayers - (s.sittingOut !== null ? 1 : 0);

export function dealHand(rules: Rules, dealer: number, rng: Rng = Math.random): HandState {
  const deck = shuffle(newDeck(), rng);
  const n = rules.numPlayers;
  const hands: Card[][] = [];
  for (let i = 0; i < n; i++) hands.push([]);
  // Deal 5 to each player starting left of the dealer.
  let k = 0;
  for (let round = 0; round < 5; round++) {
    for (let i = 1; i <= n; i++) hands[(dealer + i) % n].push(deck[k++]);
  }
  const upCard = deck[k++];
  const kitty = deck.slice(k);
  return {
    rules,
    dealer,
    hands,
    dealtHands: hands.map((h) => h.slice()),
    upCard,
    kitty,
    phase: 'bid1',
    turn: (dealer + 1) % n,
    bids: [],
    trump: null,
    maker: null,
    alone: false,
    sittingOut: null,
    upCardTaken: false,
    discarded: null,
    tricks: [],
  };
}

/** Build a hand from explicit cards (used by drills and tests). */
export function handFromCards(rules: Rules, dealer: number, hands: Card[][], upCard: Card): HandState {
  const used = new Set<Card>([...hands.flat(), upCard]);
  const kitty = newDeck().filter((c) => !used.has(c));
  return {
    rules,
    dealer,
    hands: hands.map((h) => h.slice()),
    dealtHands: hands.map((h) => h.slice()),
    upCard,
    kitty,
    phase: 'bid1',
    turn: (dealer + 1) % rules.numPlayers,
    bids: [],
    trump: null,
    maker: null,
    alone: false,
    sittingOut: null,
    upCardTaken: false,
    discarded: null,
    tricks: [],
  };
}

export const currentTrick = (s: HandState): Trick | null => {
  const t = s.tricks[s.tricks.length - 1];
  return t && t.winner === null ? t : null;
};

export const completedTricks = (s: HandState) => s.tricks.filter((t) => t.winner !== null);

export function trickWinner(plays: PlayedCard[], trump: Suit): number {
  const led = effSuit(plays[0].card, trump);
  let best = plays[0];
  let bestP = cardPower(best.card, trump, led);
  for (const pc of plays.slice(1)) {
    const pw = cardPower(pc.card, trump, led);
    if (pw > bestP) {
      best = pc;
      bestP = pw;
    }
  }
  return best.player;
}

/** Cards a player may legally play right now. */
export function legalCards(s: HandState, p: number): Card[] {
  const hand = s.hands[p];
  const t = currentTrick(s);
  if (!t || t.plays.length === 0 || !s.trump) return hand.slice();
  const led = effSuit(t.plays[0].card, s.trump);
  const follow = hand.filter((c) => effSuit(c, s.trump) === led);
  return follow.length ? follow : hand.slice();
}

export function legalActions(s: HandState): Action[] {
  const p = s.turn;
  const lonerOk = s.rules.allowLoner && s.rules.numPlayers === 4;
  switch (s.phase) {
    case 'bid1': {
      const acts: Action[] = [{ type: 'pass' }, { type: 'order', alone: false }];
      if (lonerOk) acts.push({ type: 'order', alone: true });
      return acts;
    }
    case 'bid2': {
      const acts: Action[] = [];
      const stuck = s.rules.stickDealer && p === s.dealer;
      if (!stuck) acts.push({ type: 'pass' });
      for (const suit of SUITS) {
        if (suit === suitOf(s.upCard)) continue;
        acts.push({ type: 'call', suit, alone: false });
        if (lonerOk) acts.push({ type: 'call', suit, alone: true });
      }
      return acts;
    }
    case 'discard':
      return s.hands[p].map((card) => ({ type: 'discard', card }) as Action);
    case 'play':
      return legalCards(s, p).map((card) => ({ type: 'play', card }) as Action);
    default:
      return [];
  }
}

function clone(s: HandState): HandState {
  return {
    ...s,
    hands: s.hands.map((h) => h.slice()),
    bids: s.bids.slice(),
    tricks: s.tricks.map((t) => ({ ...t, plays: t.plays.slice() })),
  };
}

function startPlay(s: HandState) {
  s.phase = 'play';
  const leader = nextPlayer(s, s.dealer);
  s.tricks = [{ leader, plays: [], winner: null }];
  s.turn = leader;
}

function makeTrump(s: HandState, p: number, suit: Suit, alone: boolean) {
  s.trump = suit;
  s.maker = p;
  s.alone = alone;
  s.sittingOut = alone ? partnerOf(s.rules, p) : null;
}

export function applyAction(state: HandState, a: Action): HandState {
  const s = clone(state);
  const p = s.turn;
  const n = s.rules.numPlayers;
  switch (s.phase) {
    case 'bid1': {
      if (a.type === 'pass') {
        s.bids.push({ player: p, round: 1, action: a });
        if (p === s.dealer) {
          s.phase = 'bid2';
          s.turn = (s.dealer + 1) % n;
        } else s.turn = (p + 1) % n;
        return s;
      }
      if (a.type !== 'order') throw new Error('Illegal action in round 1');
      s.bids.push({ player: p, round: 1, action: a });
      makeTrump(s, p, suitOf(s.upCard), a.alone);
      if (s.sittingOut === s.dealer) {
        // The dealer's partner went alone: the dealer sits out and the up card is turned down.
        startPlay(s);
      } else {
        s.hands[s.dealer].push(s.upCard);
        s.upCardTaken = true;
        s.phase = 'discard';
        s.turn = s.dealer;
      }
      return s;
    }
    case 'discard': {
      if (a.type !== 'discard') throw new Error('Dealer must discard');
      const i = s.hands[p].indexOf(a.card);
      if (i < 0) throw new Error('Card not in hand');
      s.hands[p].splice(i, 1);
      s.discarded = a.card;
      startPlay(s);
      return s;
    }
    case 'bid2': {
      if (a.type === 'pass') {
        if (s.rules.stickDealer && p === s.dealer) throw new Error('Dealer is stuck');
        s.bids.push({ player: p, round: 2, action: a });
        if (p === s.dealer) s.phase = 'passedOut';
        else s.turn = (p + 1) % n;
        return s;
      }
      if (a.type !== 'call' || a.suit === suitOf(s.upCard)) throw new Error('Illegal call');
      s.bids.push({ player: p, round: 2, action: a });
      makeTrump(s, p, a.suit, a.alone);
      startPlay(s);
      return s;
    }
    case 'play': {
      if (a.type !== 'play') throw new Error('Must play a card');
      const legal = legalCards(s, p);
      if (!legal.includes(a.card)) throw new Error(`Illegal card ${a.card}`);
      s.hands[p] = s.hands[p].filter((c) => c !== a.card);
      const t = s.tricks[s.tricks.length - 1];
      t.plays.push({ player: p, card: a.card });
      if (t.plays.length === activePlayers(s)) {
        t.winner = trickWinner(t.plays, s.trump!);
        if (s.tricks.length === 5) {
          s.phase = 'handOver';
          s.turn = -1;
        } else {
          s.tricks.push({ leader: t.winner, plays: [], winner: null });
          s.turn = t.winner;
        }
      } else s.turn = nextPlayer(s, p);
      return s;
    }
    default:
      throw new Error(`No actions in phase ${s.phase}`);
  }
}

export interface HandResult {
  makerTricks: number;
  /** Points awarded per score slot. */
  points: number[];
  outcome: 'made' | 'march' | 'euchred';
  summary: string;
}

/** Points for the making side given its trick count (negative = defenders score that many). */
export function makerPoints(makerTricks: number, alone: boolean): number {
  if (makerTricks === 5) return alone ? 4 : 2;
  if (makerTricks >= 3) return 1;
  return -2;
}

export function handResult(s: HandState): HandResult {
  const makerTricks = s.tricks.filter((t) => t.winner !== null && isMakerSide(s, t.winner)).length;
  const pts = makerPoints(makerTricks, s.alone);
  const points = new Array(scoreSlots(s.rules)).fill(0);
  const maker = s.maker!;
  if (pts > 0) points[scoreIndex(s.rules, maker)] += pts;
  else {
    for (let p = 0; p < s.rules.numPlayers; p++) {
      if (!isMakerSide(s, p)) points[scoreIndex(s.rules, p)] = 2;
    }
  }
  const outcome = makerTricks === 5 ? 'march' : makerTricks >= 3 ? 'made' : 'euchred';
  const summary =
    outcome === 'euchred'
      ? `Euchred! The makers took only ${makerTricks} trick${makerTricks === 1 ? '' : 's'}.`
      : outcome === 'march'
        ? `March! The makers took all 5 tricks${s.alone ? ' alone' : ''}.`
        : `The makers took ${makerTricks} tricks.`;
  return { makerTricks, points, outcome, summary };
}

/** Every card that has been played so far, in order. */
export const playedCards = (s: HandState): Card[] => s.tricks.flatMap((t) => t.plays.map((p) => p.card));

/** Effective suits each player is known to be void in (from failing to follow suit). */
export function knownVoids(s: HandState): Set<Suit>[] {
  const voids: Set<Suit>[] = [];
  for (let i = 0; i < s.rules.numPlayers; i++) voids.push(new Set());
  if (!s.trump) return voids;
  for (const t of s.tricks) {
    if (!t.plays.length) continue;
    const led = effSuit(t.plays[0].card, s.trump);
    for (const pc of t.plays.slice(1)) if (effSuit(pc.card, s.trump) !== led) voids[pc.player].add(led);
  }
  return voids;
}

/** Position within the current trick: 1 = leading, 2 = second hand, etc. */
export const seatInTrick = (s: HandState) => (currentTrick(s)?.plays.length ?? 0) + 1;

export function describeAction(a: Action, s: HandState): string {
  switch (a.type) {
    case 'pass':
      return 'Pass';
    case 'order':
      return s.turn === s.dealer
        ? `Pick it up${a.alone ? ' and go alone' : ''}`
        : `Order up ${s.upCard[0] === 'T' ? '10' : s.upCard[0]}${suitSym(suitOf(s.upCard))}${a.alone ? ' alone' : ''}`;
    case 'call':
      return `Call ${suitName(a.suit)}${a.alone ? ' alone' : ''}`;
    case 'discard':
      return `Discard ${a.card[0] === 'T' ? '10' : a.card[0]}${suitSym(suitOf(a.card))}`;
    case 'play':
      return `Play ${a.card[0] === 'T' ? '10' : a.card[0]}${suitSym(suitOf(a.card))}`;
  }
}

const suitSym = (s: Suit) => ({ S: '♠', H: '♥', D: '♦', C: '♣' })[s];
const suitName = (s: Suit) => ({ S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' })[s];

export const sameAction = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);
