// Hand/crib counting (the show) and pegging scores, with itemised breakdowns for teaching.
import { type Card, cardLabel, cardValue, rankNum, rankOf, sortCards, suitOf } from './cards';

export type ScoreKind = 'fifteen' | 'pair' | 'run' | 'flush' | 'nobs' | 'heels' | 'thirtyone' | 'go';

export interface ScoreItem {
  kind: ScoreKind;
  cards: Card[];
  points: number;
  text: string;
}

export interface HandScore {
  total: number;
  items: ScoreItem[];
}

const labels = (cs: Card[]) => sortCards(cs).map(cardLabel).join(' ');

/** Count a 4-card hand (or crib) with the starter. */
export function scoreHand(hand: Card[], starter: Card | null, isCrib = false): HandScore {
  const all = starter ? [...hand, starter] : hand.slice();
  const items: ScoreItem[] = [];

  // Fifteens: every combination adding to 15.
  const n = all.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    let sum = 0;
    const cs: Card[] = [];
    for (let i = 0; i < n; i++)
      if (mask & (1 << i)) {
        sum += cardValue(all[i]);
        cs.push(all[i]);
      }
    if (sum === 15) items.push({ kind: 'fifteen', cards: cs, points: 2, text: `Fifteen: ${labels(cs)}` });
  }

  // Pairs (grouped: pair, pair royal, double pair royal).
  const byRank = new Map<string, Card[]>();
  for (const c of all) byRank.set(rankOf(c), [...(byRank.get(rankOf(c)) ?? []), c]);
  for (const cs of byRank.values()) {
    if (cs.length < 2) continue;
    const pts = (cs.length * (cs.length - 1)) / 2 * 2;
    const name = cs.length === 2 ? 'Pair' : cs.length === 3 ? 'Pair royal (three of a kind)' : 'Double pair royal (four of a kind)';
    items.push({ kind: 'pair', cards: cs, points: pts, text: `${name}: ${labels(cs)}` });
  }

  // Runs: maximal sequences of 3+ consecutive ranks; duplicates multiply (double runs etc.).
  const ranks = [...new Set(all.map(rankNum))].sort((a, b) => a - b);
  let i = 0;
  while (i < ranks.length) {
    let j = i;
    while (j + 1 < ranks.length && ranks[j + 1] === ranks[j] + 1) j++;
    const len = j - i + 1;
    if (len >= 3) {
      const groups = ranks.slice(i, j + 1).map((r) => all.filter((c) => rankNum(c) === r));
      // Enumerate each distinct run (one card from each rank).
      const runs: Card[][] = [[]];
      for (const g of groups) {
        const next: Card[][] = [];
        for (const r of runs) for (const c of g) next.push([...r, c]);
        runs.splice(0, runs.length, ...next);
      }
      for (const r of runs) items.push({ kind: 'run', cards: r, points: len, text: `Run of ${len}: ${labels(r)}` });
    }
    i = j + 1;
  }

  // Flush: four in the hand (not crib) of one suit, or all five.
  if (hand.length === 4) {
    const s = suitOf(hand[0]);
    if (hand.every((c) => suitOf(c) === s)) {
      if (starter && suitOf(starter) === s) items.push({ kind: 'flush', cards: all, points: 5, text: `Flush of five: ${labels(all)}` });
      else if (!isCrib) items.push({ kind: 'flush', cards: hand, points: 4, text: `Flush of four: ${labels(hand)}` });
    }
  }

  // Nobs: the jack of the starter's suit in hand.
  if (starter) {
    const nobs = hand.find((c) => rankOf(c) === 'J' && suitOf(c) === suitOf(starter));
    if (nobs) items.push({ kind: 'nobs', cards: [nobs], points: 1, text: `His nobs: ${cardLabel(nobs)} matches the starter's suit` });
  }

  return { total: items.reduce((a, b) => a + b.points, 0), items };
}

/** Points just counted from a breakdown, grouped by kind (e.g. "fifteen 6, pairs 2, run 3"). */
export function summarize(hs: HandScore): string {
  if (!hs.total) return 'nineteen (no points)';
  const by = new Map<ScoreKind, number>();
  for (const it of hs.items) by.set(it.kind, (by.get(it.kind) ?? 0) + it.points);
  const name: Record<string, string> = { fifteen: 'fifteens', pair: 'pairs', run: 'runs', flush: 'flush', nobs: 'nobs' };
  return [...by].map(([k, v]) => `${name[k]} ${v}`).join(', ');
}

/** Points scored by playing the last card of `seq` (the current count sequence), excluding go/last card. */
export function peggingScore(seq: Card[]): ScoreItem[] {
  const items: ScoreItem[] = [];
  const count = seq.reduce((a, c) => a + cardValue(c), 0);
  const last = seq[seq.length - 1];
  if (count === 15) items.push({ kind: 'fifteen', cards: [last], points: 2, text: 'Fifteen for 2' });
  if (count === 31) items.push({ kind: 'thirtyone', cards: [last], points: 2, text: 'Thirty-one for 2' });
  // Pairs with the immediately preceding cards.
  let k = 1;
  while (k < seq.length && rankOf(seq[seq.length - 1 - k]) === rankOf(last)) k++;
  if (k >= 2) {
    const pts = k === 2 ? 2 : k === 3 ? 6 : 12;
    items.push({ kind: 'pair', cards: seq.slice(-k), points: pts, text: k === 2 ? 'Pair for 2' : k === 3 ? 'Pair royal for 6' : 'Double pair royal for 12' });
  }
  // Runs: the longest tail of 3+ cards that form a run in any order.
  for (let len = seq.length; len >= 3; len--) {
    const tail = seq.slice(-len).map(rankNum).sort((a, b) => a - b);
    if (tail.every((r, i) => i === 0 || r === tail[i - 1] + 1)) {
      items.push({ kind: 'run', cards: seq.slice(-len), points: len, text: `Run of ${len} for ${len}` });
      break;
    }
  }
  return items;
}

export const sumPoints = (items: ScoreItem[]) => items.reduce((a, b) => a + b.points, 0);
