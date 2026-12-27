// Cribbage game state machine for 2, 3 and 4 (partners) players.
// Seats are numbered clockwise; the human is seat 0. Play and counting start left of the dealer.

import { type Card, type Rng, cardValue, newDeck, rankOf, shuffle } from './cards';
import { type HandScore, type ScoreItem, peggingScore, scoreHand, sumPoints } from './scoring';

export type NumPlayers = 2 | 3 | 4;

export interface Rules {
  numPlayers: NumPlayers;
  target: number;
  /** If a player under-counts their hand, opponents may claim the missed points. */
  muggins: boolean;
}

export const DEFAULT_RULES: Rules = { numPlayers: 2, target: 121, muggins: false };

export type Phase = 'discard' | 'play' | 'show' | 'handOver' | 'gameOver';

export interface ScoreEvent {
  /** Player whose action earned the points (or who is credited, e.g. muggins). */
  player: number;
  points: number;
  phase: 'cut' | 'play' | 'show';
  text: string;
  items?: ScoreItem[];
}

export interface PlayRecord {
  player: number;
  card: Card;
  /** Count after this card. */
  count: number;
  /** Which count sequence (0, 1, 2…) this card belongs to. */
  sequence: number;
  points: number;
}

/** One entry in the show: a player's hand, or the crib. */
export interface ShowItem {
  owner: number;
  isCrib: boolean;
  cards: Card[];
}

export interface CribState {
  rules: Rules;
  dealer: number;
  /** Scores per slot (players, or teams in 4-player). */
  scores: number[];
  /** Previous score per slot (the back peg). */
  backPegs: number[];
  phase: Phase;
  /** Cards dealt to each player (before discarding). */
  dealt: Card[][];
  /** Cards held: during discard the full deal; afterwards the 4 kept cards. */
  hands: Card[][];
  /** Each player's discard to the crib once made. */
  discards: (Card[] | null)[];
  /** In 3-player one card is dealt straight to the crib. */
  cribExtra: Card[];
  crib: Card[];
  starter: Card | null;
  /** Remaining deck (after dealing), starter is cut from here. */
  stock: Card[];
  // --- Pegging ---
  turn: number;
  /** Cards not yet played, per player. */
  toPlay: Card[][];
  count: number;
  sequence: number;
  /** Cards in the current count sequence, in order. */
  seq: Card[];
  /** Players who have said "go" in the current sequence. */
  saidGo: boolean[];
  lastPlayer: number | null;
  plays: PlayRecord[];
  // --- Show ---
  showOrder: ShowItem[];
  showStep: number;
  events: ScoreEvent[];
  winner: number | null;
  handNumber: number;
}

export const scoreSlot = (rules: Rules, p: number) => (rules.numPlayers === 4 ? p % 2 : p);
export const slotCount = (rules: Rules) => (rules.numPlayers === 4 ? 2 : rules.numPlayers);
export const sameSide = (rules: Rules, a: number, b: number) => scoreSlot(rules, a) === scoreSlot(rules, b);
export const discardCount = (rules: Rules) => (rules.numPlayers === 2 ? 2 : 1);
export const dealCount = (rules: Rules) => (rules.numPlayers === 2 ? 6 : 5);
const next = (s: CribState, p: number) => (p + 1) % s.rules.numPlayers;

export function newGame(rules: Rules, dealer: number, rng: Rng = Math.random): CribState {
  const blank: CribState = {
    rules,
    dealer,
    scores: new Array(slotCount(rules)).fill(0),
    backPegs: new Array(slotCount(rules)).fill(0),
    phase: 'discard',
    dealt: [],
    hands: [],
    discards: [],
    cribExtra: [],
    crib: [],
    starter: null,
    stock: [],
    turn: -1,
    toPlay: [],
    count: 0,
    sequence: 0,
    seq: [],
    saidGo: [],
    lastPlayer: null,
    plays: [],
    showOrder: [],
    showStep: 0,
    events: [],
    winner: null,
    handNumber: 0,
  };
  return deal(blank, dealer, rng);
}

/** Deal a new hand (keeps scores). */
export function deal(prev: CribState, dealer: number, rng: Rng = Math.random): CribState {
  const rules = prev.rules;
  const n = rules.numPlayers;
  const deck = shuffle(newDeck(), rng);
  const hands: Card[][] = Array.from({ length: n }, () => []);
  let k = 0;
  for (let r = 0; r < dealCount(rules); r++) for (let i = 1; i <= n; i++) hands[(dealer + i) % n].push(deck[k++]);
  const cribExtra = n === 3 ? [deck[k++]] : [];
  return {
    ...prev,
    dealer,
    phase: 'discard',
    dealt: hands.map((h) => h.slice()),
    hands,
    discards: new Array(n).fill(null),
    cribExtra,
    crib: [],
    starter: null,
    stock: deck.slice(k),
    turn: -1,
    toPlay: [],
    count: 0,
    sequence: 0,
    seq: [],
    saidGo: new Array(n).fill(false),
    lastPlayer: null,
    plays: [],
    showOrder: [],
    showStep: 0,
    events: [],
    handNumber: prev.handNumber + 1,
  };
}

/** Deal with fixed cards (drills and tests). Starter may be given to cut it. */
export function dealFixed(rules: Rules, dealer: number, hands: Card[][], scores?: number[], starter?: Card): CribState {
  const used = new Set<Card>(hands.flat());
  let stock = newDeck().filter((c) => !used.has(c));
  const n = rules.numPlayers;
  let cribExtra: Card[] = [];
  if (n === 3) {
    cribExtra = [stock.find((c) => c !== starter)!];
    stock = stock.filter((c) => c !== cribExtra[0]);
  }
  if (starter) stock = [starter, ...stock.filter((c) => c !== starter)];
  const s = newGame(rules, dealer, () => 0.5);
  return {
    ...s,
    scores: scores ? scores.slice() : s.scores,
    backPegs: scores ? scores.slice() : s.backPegs,
    dealt: hands.map((h) => h.slice()),
    hands: hands.map((h) => h.slice()),
    cribExtra,
    stock,
    handNumber: 1,
  };
}

function clone(s: CribState): CribState {
  return {
    ...s,
    scores: s.scores.slice(),
    backPegs: s.backPegs.slice(),
    hands: s.hands.map((h) => h.slice()),
    discards: s.discards.slice(),
    toPlay: s.toPlay.map((h) => h.slice()),
    seq: s.seq.slice(),
    saidGo: s.saidGo.slice(),
    plays: s.plays.slice(),
    events: s.events.slice(),
    crib: s.crib.slice(),
  };
}

/** Add points; ends the game immediately if the target is reached. Returns true if the game is over. */
function award(s: CribState, player: number, points: number, ev: Omit<ScoreEvent, 'player' | 'points'>): boolean {
  if (points <= 0) return false;
  const slot = scoreSlot(s.rules, player);
  s.backPegs[slot] = s.scores[slot];
  s.scores[slot] = Math.min(s.rules.target, s.scores[slot] + points);
  s.events.push({ player, points, ...ev });
  if (s.scores[slot] >= s.rules.target) {
    s.phase = 'gameOver';
    s.winner = slot;
    s.turn = -1;
    return true;
  }
  return false;
}

export type Action =
  | { type: 'discard'; player: number; cards: Card[] }
  | { type: 'play'; card: Card }
  /** Advance the show. `claimed` is what the counting player says the item is worth (counting practice). */
  | { type: 'count'; claimed?: number };

export const canPlay = (s: CribState, p: number, c: Card) => s.toPlay[p].includes(c) && s.count + cardValue(c) <= 31;
export const playable = (s: CribState, p: number) => s.toPlay[p].filter((c) => s.count + cardValue(c) <= 31);

/** The player who must act next (during discard: the lowest seat that hasn't discarded). */
export function actor(s: CribState): number {
  if (s.phase === 'discard') return s.discards.findIndex((d) => d === null);
  if (s.phase === 'play') return s.turn;
  if (s.phase === 'show') return s.showOrder[s.showStep]?.owner ?? -1;
  return -1;
}

function startPlay(s: CribState) {
  s.crib = [...s.discards.flatMap((d) => d!), ...s.cribExtra];
  s.starter = s.stock[0];
  s.phase = 'play';
  s.toPlay = s.hands.map((h) => h.slice());
  s.turn = next(s, s.dealer);
  if (rankOf(s.starter) === 'J') {
    if (award(s, s.dealer, 2, { phase: 'cut', text: 'His heels: the starter is a jack (2 to the dealer)' })) return;
  }
  resolveGoes(s);
}

/** Handle players who cannot play: say go, award go points, start new count sequences, end the play. */
function resolveGoes(s: CribState) {
  const n = s.rules.numPlayers;
  for (let guard = 0; guard < 200 && s.phase === 'play'; guard++) {
    if (s.toPlay.every((h) => h.length === 0)) {
      // Last card scores 1, unless the count just hit 31 (already scored, count reset to 0).
      if (s.count > 0 && s.lastPlayer !== null) {
        if (award(s, s.lastPlayer, 1, { phase: 'play', text: 'Last card for 1' })) return;
      }
      beginShow(s);
      return;
    }
    const p = s.turn;
    if (!s.saidGo[p] && playable(s, p).length > 0) return; // waiting for this player to play
    s.saidGo[p] = true;
    const stuck = [...Array(n).keys()].every((q) => s.saidGo[q] || playable(s, q).length === 0);
    if (stuck) {
      // Nobody can play: the last player to play scores the go, then a new count begins.
      if (s.count > 0 && s.lastPlayer !== null) {
        if (award(s, s.lastPlayer, 1, { phase: 'play', text: 'Go for 1' })) return;
      }
      newSequence(s, next(s, s.lastPlayer ?? p));
      continue;
    }
    s.turn = next(s, p);
  }
}

function newSequence(s: CribState, leader: number) {
  s.count = 0;
  s.seq = [];
  s.sequence++;
  s.saidGo = new Array(s.rules.numPlayers).fill(false);
  s.turn = leader;
}

function beginShow(s: CribState) {
  s.phase = 'show';
  s.turn = -1;
  const n = s.rules.numPlayers;
  const order: ShowItem[] = [];
  for (let i = 1; i <= n; i++) {
    const p = (s.dealer + i) % n;
    order.push({ owner: p, isCrib: false, cards: s.hands[p] });
  }
  order.push({ owner: s.dealer, isCrib: true, cards: s.crib });
  s.showOrder = order;
  s.showStep = 0;
}

export function showScore(s: CribState, item: ShowItem): HandScore {
  return scoreHand(item.cards, s.starter, item.isCrib);
}

export function applyAction(state: CribState, a: Action): CribState {
  const s = clone(state);
  switch (a.type) {
    case 'discard': {
      if (s.phase !== 'discard') throw new Error('Not discarding now');
      if (s.discards[a.player]) throw new Error('Already discarded');
      if (a.cards.length !== discardCount(s.rules)) throw new Error('Wrong number of cards');
      for (const c of a.cards) if (!s.hands[a.player].includes(c)) throw new Error('Card not in hand');
      s.discards[a.player] = a.cards.slice();
      s.hands[a.player] = s.hands[a.player].filter((c) => !a.cards.includes(c));
      if (s.discards.every(Boolean)) startPlay(s);
      return s;
    }
    case 'play': {
      if (s.phase !== 'play') throw new Error('Not pegging now');
      const p = s.turn;
      if (!canPlay(s, p, a.card)) throw new Error(`Cannot play ${a.card}`);
      s.toPlay[p] = s.toPlay[p].filter((c) => c !== a.card);
      s.seq.push(a.card);
      s.count += cardValue(a.card);
      s.lastPlayer = p;
      const items = peggingScore(s.seq);
      const pts = sumPoints(items);
      s.plays.push({ player: p, card: a.card, count: s.count, sequence: s.sequence, points: pts });
      if (pts && award(s, p, pts, { phase: 'play', text: items.map((i) => i.text).join(', '), items })) return s;
      if (s.count === 31) newSequence(s, next(s, p));
      else s.turn = next(s, p);
      resolveGoes(s);
      return s;
    }
    case 'count': {
      if (s.phase !== 'show') throw new Error('Not counting now');
      const item = s.showOrder[s.showStep];
      const hs = showScore(s, item);
      const label = item.isCrib ? 'crib' : 'hand';
      if (a.claimed !== undefined && a.claimed < hs.total && s.rules.muggins) {
        if (award(s, item.owner, a.claimed, { phase: 'show', text: `Counted ${label} for ${a.claimed} (actual ${hs.total})`, items: hs.items }))
          return s;
        // Muggins: the next opponent claims what was missed.
        let opp = next(s, item.owner);
        while (sameSide(s.rules, opp, item.owner)) opp = next(s, opp);
        if (award(s, opp, hs.total - a.claimed, { phase: 'show', text: `Muggins! Claimed ${hs.total - a.claimed} missed point${hs.total - a.claimed === 1 ? '' : 's'}` }))
          return s;
      } else if (award(s, item.owner, hs.total, { phase: 'show', text: `${item.isCrib ? 'Crib' : 'Hand'} for ${hs.total}`, items: hs.items })) return s;
      s.showStep++;
      if (s.showStep >= s.showOrder.length) s.phase = 'handOver';
      return s;
    }
  }
}

/** Points scored in this hand per slot, split by phase. */
export function handSummary(s: CribState) {
  const out = Array.from({ length: slotCount(s.rules) }, () => ({ peg: 0, show: 0, cut: 0 }));
  for (const e of s.events) {
    const slot = scoreSlot(s.rules, e.player);
    if (e.phase === 'play') out[slot].peg += e.points;
    else if (e.phase === 'show') out[slot].show += e.points;
    else out[slot].cut += e.points;
  }
  return out;
}

/** Cards this player has seen: own deal, starter, everything played. */
export function seenBy(s: CribState, p: number): Set<Card> {
  const seen = new Set<Card>(s.dealt[p]);
  if (s.starter) seen.add(s.starter);
  for (const pr of s.plays) seen.add(pr.card);
  return seen;
}
