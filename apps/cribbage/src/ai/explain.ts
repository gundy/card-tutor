// Coaching text for cribbage decisions.
import { type Grade, GRADE_LABEL, gradeLoss } from '@tutor/ui';
import { type Card, cardLabel, cardValue, rankOf, sortCards, suitOf } from '../engine/cards';
import { type CribState, sameSide } from '../engine/game';
import { peggingScore, scoreHand, summarize } from '../engine/scoring';
import { boardPosition } from './board';
import { type DiscardAnalysis, type DiscardOption, throwFeatures } from './discard';
import { type PegAnalysis, pegOptions } from './pegging';

export interface Explanation {
  headline: string;
  situation: string[];
  reasons: string[];
  verdict?: { grade: Grade; label: string; loss: number; text: string };
}

const SEATS: Record<number, string[]> = { 2: ['You', 'Opponent'], 3: ['You', 'West', 'East'], 4: ['You', 'West', 'Partner', 'East'] };
export const seatName = (s: CribState, p: number) => SEATS[s.rules.numPlayers][p];
const L = (cs: Card[]) => sortCards(cs).map(cardLabel).join(' ');
const f1 = (x: number) => x.toFixed(1);

export const DISCARD_THRESHOLDS: [number, number, number, number] = [0.15, 0.5, 1.2, 2.5];
export const PEG_THRESHOLDS: [number, number, number, number] = [0.1, 0.3, 0.7, 1.5];

const sameCards = (a: Card[], b: Card[]) => a.length === b.length && a.every((c) => b.includes(c));

function throwReasons(o: DiscardOption, s: CribState): string[] {
  const t = throwFeatures(o.discard);
  const out: string[] = [];
  const whose = o.myCrib ? 'your own crib' : `${seatName(s, s.dealer)}'s crib`;
  if (o.myCrib) {
    const good: string[] = [];
    if (t.five) good.push(t.five > 1 ? 'two 5s' : 'a 5');
    if (t.pair) good.push('a pair');
    if (t.fifteen) good.push('a fifteen');
    if (t.touching) good.push('touching cards (good for runs)');
    if (t.twoApart) good.push('cards two apart (one card fills a run)');
    if (t.suited && o.discard.length === 2) good.push('two of a suit');
    if (good.length) out.push(`Throwing ${L(o.discard)} gives ${whose} ${good.join(', ')}. That's where your points go when it's your crib.`);
    else out.push(`${L(o.discard)} are the cards that do least for your hand, so they go to your crib.`);
  } else {
    const bad: string[] = [];
    if (t.five) bad.push(t.five > 1 ? 'two 5s' : 'a 5');
    if (t.pair) bad.push('a pair');
    if (t.fifteen) bad.push('a fifteen');
    if (t.touching) bad.push('touching cards');
    if (t.twoApart) bad.push('cards two apart');
    if (bad.length)
      out.push(`This throw hands ${whose} ${bad.join(' and ')}, but keeping these cards is worth more to your hand than the crib gains.`);
    else
      out.push(
        `${L(o.discard)} is a "balking" throw: ${t.gap >= 5 ? 'far apart in rank, ' : ''}no 5, no pair and no fifteen, so it does little for ${whose}.`,
      );
  }
  if (t.jack && !o.myCrib) out.push('A jack in the crib gives the dealer a 1-in-4 chance of nobs; small, but it counts.');
  return out;
}

function keepReasons(o: DiscardOption): string[] {
  const out: string[] = [];
  const now = scoreHand(o.keep, null);
  if (now.total) out.push(`Keeping ${L(o.keep)} locks in ${now.total} before the cut (${summarize(now)}).`);
  else out.push(`${L(o.keep)} has no points before the cut, but it's flexible: many starters help it.`);
  const fives = o.keep.filter((c) => rankOf(c) === '5').length;
  if (fives) out.push(`5s are the most valuable cards to keep: sixteen of the 52 cards are worth 10, so a 5 makes fifteen often.`);
  if (o.keep.every((c) => suitOf(c) === suitOf(o.keep[0]))) out.push('All four kept cards share a suit: a flush is worth 4, or 5 if the starter matches.');
  const best = o.handDist.reduce((m, x, i) => (x > 0 ? i : m), 0);
  out.push(`Over every possible starter, this hand averages ${f1(o.handEV)} (up to ${best}).`);
  return out;
}

export function explainDiscard(s: CribState, p: number, an: DiscardAnalysis, chosen?: Card[]): Explanation {
  const best = an.best;
  const board = boardPosition(s, p);
  const situation = [
    `${sameSide(s.rules, p, s.dealer) ? (s.dealer === p ? 'You are the dealer: the crib is yours.' : 'Your partner deals: the crib is your side\'s.') : `${seatName(s, s.dealer)} deals: the crib counts for them.`}`,
    `Scores: you ${board.myScore}, best opponent ${board.oppScore}.`,
    ...board.notes,
  ];
  const reasons = [
    `Keep ${L(best.keep)}, throw ${L(best.discard)}: hand ${f1(best.handEV)} ${best.myCrib ? '+' : '−'} crib ${f1(best.cribEV)}${!best.myCrib && an.cribWeight !== 1 ? ' (counted at half: it helps only one of your two opponents)' : ''} = ${f1(best.net)} on average.`,
    ...keepReasons(best),
    ...throwReasons(best, s),
  ];
  if (an.endgameNeed !== null && best.pReach !== undefined)
    reasons.unshift(
      `Endgame: you count first and need about ${an.endgameNeed} from your hand (allowing a few pegging points), so the coach picks the keep most likely to get there: ${Math.round(best.pReach * 100)}%.`,
    );
  let verdict: Explanation['verdict'];
  if (chosen) {
    const mine = an.options.find((o) => sameCards(o.discard, chosen))!;
    const loss = Math.max(0, best.score - mine.score);
    const lossPts = an.endgameNeed !== null ? Math.max(0, best.net - mine.net) : loss;
    const grade = gradeLoss(an.endgameNeed !== null ? loss / 20 * 4 : loss, DISCARD_THRESHOLDS);
    const text =
      grade === 'best'
        ? `Throwing ${L(chosen)} was the best choice.`
        : `Throwing ${L(chosen)}: hand ${f1(mine.handEV)} ${mine.myCrib ? '+' : '−'} crib ${f1(mine.cribEV)} = ${f1(mine.net)}, about ${f1(lossPts)} points worse than throwing ${L(best.discard)}${mine.pReach !== undefined ? ` (reaches the target ${Math.round(mine.pReach * 100)}% vs ${Math.round(best.pReach! * 100)}%)` : ''}.`;
    verdict = { grade, label: GRADE_LABEL[grade], loss: lossPts, text };
  }
  return { headline: `Best: throw ${L(best.discard)}`, situation, reasons, verdict };
}

function riskText(card: Card, s: CribState, p: number): string | null {
  const opt = pegOptions(s, p).find((o) => o.card === card);
  if (!opt || !opt.worstReply || opt.risk < 0.3) return null;
  const count = s.count + cardValue(card);
  const r = opt.worstReply;
  const rank = r.rank === 'T' ? '10-card' : r.rank === 'A' ? 'ace' : r.rank;
  const pts = peggingScore([...s.seq, card, `${r.rank}S` as Card]).map((i) => i.text.toLowerCase()).join(' and ');
  return `it leaves the count at ${count}; a ${rank} reply would score ${pts} (about ${Math.round(r.prob * 100)}% likely), so expect to give back about ${f1(opt.risk)}.`;
}

export function explainPeg(s: CribState, p: number, an: PegAnalysis, chosen?: Card): Explanation {
  const best = an.best;
  const board = boardPosition(s, p);
  const next = (p + 1) % s.rules.numPlayers;
  const situation = [
    s.seq.length ? `Count is ${s.count}. Played this count: ${s.seq.map(cardLabel).join(', ')}.` : 'You lead a new count.',
    `${seatName(s, next)} plays next and holds ${s.toPlay[next].length} card${s.toPlay[next].length === 1 ? '' : 's'}${s.saidGo[next] ? ' (and has said go)' : ''}.`,
    ...board.notes.slice(0, 1),
  ];
  const reasons: string[] = [];
  const imm = peggingScore([...s.seq, best.card]);
  if (imm.length) reasons.push(`${cardLabel(best.card)} scores now: ${imm.map((i) => i.text.toLowerCase()).join(', ')}.`);
  if (!s.seq.length) {
    if (cardValue(best.card) <= 4) reasons.push(`Leading a ${cardLabel(best.card)} (4 or lower) means no single card can make fifteen.`);
    else if (cardValue(best.card) === 10 && s.toPlay[p].some((c) => rankOf(c) === '5'))
      reasons.push('Leading a 10-card while holding a 5: if they make fifteen with a 5 of their own, you can answer by pairing it.');
    else if (cardValue(best.card) === 10) reasons.push('A 10-card lead gives away nothing immediately except a 5 for fifteen.');
  }
  const rt = riskText(best.card, s, p);
  if (rt) reasons.push(`Risk: ${rt} It's still the best of your options.`);
  else if (!imm.length) reasons.push(`${cardLabel(best.card)} is the safest card: it gives the next player the least to score with.`);
  reasons.push(
    `Playing the rest of the count out over ${an.samples} possible deals of the unseen cards: you +${f1(best.mine)} vs them +${f1(best.theirs)} from here.`,
  );
  let verdict: Explanation['verdict'];
  if (chosen) {
    const mine = an.options.find((o) => o.card === chosen)!;
    const loss = Math.max(0, best.ev - mine.ev);
    const grade = gradeLoss(loss, PEG_THRESHOLDS);
    const why0 = riskText(chosen, s, p);
    const why = why0 && why0[0].toUpperCase() + why0.slice(1);
    verdict = {
      grade,
      label: GRADE_LABEL[grade],
      loss,
      text:
        grade === 'best'
          ? `${cardLabel(chosen)} was the best play.`
          : `${cardLabel(chosen)} nets about ${f1(loss)} fewer pegging points than ${cardLabel(best.card)}.${why ? ' ' + why : ''}`,
    };
  }
  return { headline: `Best: play ${cardLabel(best.card)}`, situation, reasons, verdict };
}
