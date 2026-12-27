// Turns analysis numbers plus euchre principles into readable coaching.

import { type Card, type Suit, SUIT_NAME, SUIT_SYMBOL, cardLabel, cardName, effSuit, isTrump, rankInSuit, suitOf } from '../engine/cards';
import { type Action, type HandState, describeAction, isMakerSide, partnerOf, sameAction } from '../engine/game';
import type { CoachExplanation } from '@tutor/ui';
import { type Analysis, type OptionStat, GRADE_LABEL, gradeChoice, tiedWithBest } from './analysis';
import { chooseDiscard, evaluateBid, heuristicBid, heuristicPlay, isBoss, playContext, thresholds } from './heuristics';

export type Explanation = CoachExplanation;

const SEAT_NAMES: Record<number, string[]> = {
  4: ['You', 'West', 'Partner', 'East'],
  3: ['You', 'West', 'East'],
  2: ['You', 'Opponent'],
};

/** Display name of a seat. The human is always seat 0 (bottom of the table). */
export const seatName = (s: HandState, p: number): string => SEAT_NAMES[s.rules.numPlayers][p];

export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const signed = (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(2)}`;

const suitWord = (s: Suit) => `${SUIT_NAME[s]} ${SUIT_SYMBOL[s]}`;

function list(cards: Card[], trump: Suit | null) {
  return cards.length ? cards.map((c) => cardName(c, trump).replace(/ \((right|left) bower\)/, (_m, w) => ` (${w})`)).join(', ') : 'none';
}

function optionLine(o: OptionStat, s: HandState, me: number, bidding: boolean): string {
  const parts = [`${signed(o.ev)} pts`];
  if (bidding && o.pPassOut !== undefined && o.pPassOut > 0.02) parts.push(`passed out ${pct(o.pPassOut)}`);
  if (o.action.type === 'pass' && bidding) return `${o.label}: ${parts.join(', ')} (others bid as they see fit)`;
  const makerIsMe = o.action.type === 'order' || o.action.type === 'call' || (s.maker !== null && isMakerSide(s, me));
  if (bidding || makerIsMe) parts.push(`make ${pct(o.pMake)}`, `march ${pct(o.pMarch)}`, `euchred ${pct(o.pEuchre)}`);
  else parts.push(`euchre them ${pct(o.pEuchre)}`);
  return `${o.label}: ${parts.join(', ')}`;
}

export function statLines(s: HandState, an: Analysis): string[] {
  const bidding = an.phase === 'bid1' || an.phase === 'bid2';
  return an.options.map((o) => optionLine(o, s, an.player, bidding));
}

function playSituation(s: HandState, me: number): string[] {
  const ctx = playContext(s, me);
  const trump = ctx.trump;
  const out: string[] = [];
  const role = s.maker === me ? 'You called trump' : isMakerSide(s, me) ? 'Your side called trump' : 'You are defending';
  out.push(`${role} (${suitWord(trump)}${s.alone ? `, ${seatName(s, s.maker!)} is alone` : ''}). Trick ${s.tricks.length} of 5.`);
  if (ctx.seat === 1) out.push('You are leading this trick.');
  else {
    const led = ctx.led!;
    out.push(
      `${['', '', 'Second', 'Third', 'Fourth'][ctx.seat] ?? ''} to play. ${suitWord(led)} was led; ${seatName(s, ctx.winner!)} is winning with ${cardName(ctx.winningCard!, trump)}${ctx.partnerWinning ? ' (your side)' : ''}.`,
    );
  }
  const upWithDealer = s.upCardTaken && me !== s.dealer && ctx.unseenTrump.includes(s.upCard);
  const hiddenTrump = ctx.unseenTrump.filter((c) => !(upWithDealer && c === s.upCard));
  out.push(
    `Trump still out: ${list(hiddenTrump, trump)}${upWithDealer ? `, plus ${cardLabel(s.upCard)} in the dealer's hand` : ''}${s.rules.numPlayers === 2 ? ' (in 2-player, many of these are in the undealt pile)' : ''}.`,
  );
  const voids = ctx.voids
    .map((v, p) => (p !== me && v.size ? `${seatName(s, p)} is out of ${[...v].map((x) => SUIT_SYMBOL[x]).join('')}` : ''))
    .filter(Boolean);
  if (voids.length) out.push(`Known voids: ${voids.join('; ')}.`);
  return out;
}

function cardRole(c: Card, s: HandState, me: number): string {
  const ctx = playContext(s, me);
  const trump = ctx.trump;
  const t = isTrump(c, trump);
  if (ctx.seat === 1) {
    if (t && isBoss(c, ctx)) return `${cardName(c, trump)} is the highest trump left: leading it draws trump from the other hands without risk.`;
    if (t) return `Leading ${cardName(c, trump)} pulls trump, protecting your side's winners in other suits.`;
    if (isBoss(c, ctx)) return `${cardLabel(c)} is the highest ${SUIT_NAME[effSuit(c, trump)].toLowerCase()} still out: it wins unless someone is void and trumps.`;
    return `Leading ${cardLabel(c)} gives the trick away cheaply and lets the right players act after you.`;
  }
  const following = effSuit(c, trump) === ctx.led;
  if (ctx.partnerWinning && !following && !t) return `Your side is already winning; ${cardLabel(c)} is a free discard.`;
  if (!following && t) return `Trumping with ${cardName(c, trump)} takes a trick you couldn't win by following.`;
  if (!following) return `Discarding ${cardLabel(c)} keeps your trump and winners for later tricks${ctx.hand.filter((h) => effSuit(h, trump) === effSuit(c, trump)).length === 1 ? ` and voids you in ${SUIT_SYMBOL[effSuit(c, trump)]}` : ''}.`;
  const highest = ctx.legal.every((x) => rankInSuit(x, trump) <= rankInSuit(c, trump));
  if (highest) return `${cardName(c, trump)} is your strongest card in the suit.`;
  return `${cardName(c, trump)} is a low card that saves your stronger cards.`;
}

function playReasons(s: HandState, me: number, an: Analysis): string[] {
  const best = an.best.action as { card: Card };
  const rule = heuristicPlay(s, me);
  const reasons: string[] = [];
  const ties = an.options.filter((o) => tiedWithBest(an, o));
  if (ties.length > 1)
    reasons.push(`It barely matters among ${ties.map((o) => cardLabel((o.action as { card: Card }).card)).join(', ')}: they score about the same.`);
  if (rule.card === best.card || ties.some((o) => (o.action as { card: Card }).card === rule.card)) reasons.push(`Principle: ${rule.rule}`);
  else {
    reasons.push(cardRole(best.card, s, me));
    reasons.push(
      `The rule of thumb says ${cardLabel(rule.card)} ("${rule.rule}"), but simulating the hidden cards finds ${cardLabel(best.card)} scores ${(an.best.ev - (an.options.find((o) => (o.action as { card: Card }).card === rule.card)?.ev ?? an.best.ev)).toFixed(2)} pts better here.`,
    );
  }
  return reasons;
}

function bidReasons(s: HandState, me: number, an: Analysis): { situation: string[]; reasons: string[] } {
  const situation: string[] = [];
  const reasons: string[] = [];
  const n = s.rules.numPlayers;
  const up = s.upCard;
  const round = s.phase === 'bid1' ? 1 : 2;
  const th = thresholds(s);
  const dealerName = seatName(s, s.dealer);
  const seatRole =
    me === s.dealer
      ? 'You are the dealer'
      : n === 4 && partnerOf(s.rules, me) === s.dealer
        ? 'Your partner is the dealer'
        : `${dealerName} (an opponent) is the dealer`;
  situation.push(`${seatRole}. Up card: ${cardLabel(up)}. Round ${round} of bidding.`);
  if (round === 2) situation.push(`${SUIT_NAME[suitOf(up)]} was turned down, so it can't be called.`);

  const suits: Suit[] = round === 1 ? [suitOf(up)] : (['S', 'H', 'D', 'C'] as Suit[]).filter((x) => x !== suitOf(up));
  for (const suit of suits) {
    const e = evaluateBid(s, me, suit, round);
    const trumps = (me === s.dealer && round === 1 ? [...s.hands[me], up] : s.hands[me]).filter((c) => isTrump(c, suit));
    situation.push(
      `If ${suitWord(suit)} were trump: ${e.trumpCount} trump (${list(trumps, suit)}), ${e.offAces} off-suit ace${e.offAces === 1 ? '' : 's'}${e.voids ? `, ${e.voids} void${e.voids > 1 ? 's' : ''}` : ''}. Hand score ${e.total.toFixed(1)} (bid at about ${th.order.toFixed(1)}${n === 4 ? `, alone at about ${th.alone.toFixed(1)}` : ''}).`,
    );
    for (const note of e.notes) if (!situation.includes(note)) situation.push(note);
  }
  const best = an.best;
  const pass = an.options.find((o) => o.action.type === 'pass');
  if (best.action.type === 'pass') {
    reasons.push('Passing is best: your hand is not strong enough to expect 3 tricks often enough to beat the risk of being euchred (-2).');
    const bid = an.options.find((o) => o.action.type !== 'pass' && !(o.action as { alone: boolean }).alone);
    if (bid) reasons.push(`If you chose "${bid.label}", you'd make it ${pct(bid.pMake)} of the time and be euchred ${pct(bid.pEuchre)}.`);
  } else {
    const alone = (best.action as { alone: boolean }).alone;
    reasons.push(
      `${best.label} is best: your side makes it ${pct(best.pMake)} of the time${alone ? `, and marches alone (4 pts) ${pct(best.pMarch)} of the time` : `, with a march (2 pts) ${pct(best.pMarch)}`}, and is euchred ${pct(best.pEuchre)}.`,
    );
    if (pass) reasons.push(`Passing would average ${signed(pass.ev)} pts${pass.pPassOut ? ` (passed out ${pct(pass.pPassOut)})` : ''}, because the next bid could go against you.`);
    if (alone) {
      const partnered = an.options.find((o) => o.action.type === best.action.type && !(o.action as { alone: boolean }).alone && (o.action.type !== 'call' || (o.action as { suit: Suit }).suit === (best.action as { suit: Suit }).suit));
      if (partnered)
        reasons.push(`Going alone risks a smaller chance of making it (${pct(best.pMake)} vs ${pct(partnered.pMake)} with your partner), but the 4-point march is worth it.`);
    }
  }
  if (me === s.dealer && round === 2 && s.rules.stickDealer) reasons.push('Stick the dealer: you must name a suit, so choose the one where you hold the most trump.');
  const h = heuristicBid(s);
  if (!sameAction(h, best.action) && an.best.ev - (an.options.find((o) => sameAction(o.action, h))?.ev ?? an.best.ev) > 0.1)
    reasons.push(`The point count alone suggests "${describeAction(h, s)}", but simulation of the hidden cards favours "${best.label}".`);
  return { situation, reasons };
}

function discardReasons(s: HandState, me: number, an: Analysis): string[] {
  const trump = s.trump!;
  const best = (an.best.action as { card: Card }).card;
  const hand = s.hands[me];
  const out: string[] = [];
  const sameSuit = hand.filter((c) => effSuit(c, trump) === effSuit(best, trump));
  if (isTrump(best, trump)) out.push('Your whole hand is trump, so bury your lowest trump.');
  else if (sameSuit.length === 1) out.push(`Burying ${cardLabel(best)} leaves you void in ${suitWord(effSuit(best, trump))}, so you can trump that suit when it's led.`);
  else out.push(`${cardLabel(best)} is your least useful card: keep trump, aces and suits you can control.`);
  const h = chooseDiscard(hand, trump);
  if (h !== best && an.best.ev - (an.options.find((o) => (o.action as { card: Card }).card === h)?.ev ?? 0) > 0.06)
    out.push(`Simulation prefers this over the usual short-suit discard (${cardLabel(h)}).`);
  return out;
}

export function explain(s: HandState, an: Analysis, chosen?: Action): Explanation {
  const me = an.player;
  let situation: string[] = [];
  let reasons: string[] = [];
  if (an.phase === 'play') {
    situation = playSituation(s, me);
    reasons = playReasons(s, me, an);
  } else if (an.phase === 'discard') {
    situation = [`You picked up ${cardLabel(s.upCard)}; ${SUIT_NAME[s.trump!]} is trump. Choose a card to bury.`];
    reasons = discardReasons(s, me, an);
  } else {
    const b = bidReasons(s, me, an);
    situation = b.situation;
    reasons = b.reasons;
  }
  let verdict: Explanation['verdict'];
  if (chosen) {
    const g = gradeChoice(an, chosen);
    const label = describeAction(chosen, s);
    const text =
      g.grade === 'best'
        ? g.tie
          ? `${label} is as good as ${an.best.label}: the difference is within the simulation's margin of error.`
          : `${label} was the best choice.`
        : `${label} costs about ${g.loss.toFixed(2)} pts per hand on average compared with ${an.best.label}.`;
    verdict = { grade: g.grade, label: GRADE_LABEL[g.grade], loss: g.loss, text };
  }
  return { headline: `Best: ${an.best.label}`, situation, reasons, verdict };
}
