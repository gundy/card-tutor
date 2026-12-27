// Board strategy: where each side stands relative to the expected pace, and what that means for play.
import { type CribState, sameSide, scoreSlot, slotCount } from '../engine/game';

export type BoardMode = 'offense' | 'balanced' | 'defense';

export interface BoardPosition {
  myScore: number;
  /** Best opponent score. */
  oppScore: number;
  /** My lead, adjusted for who holds the crib this hand. */
  effectiveLead: number;
  mode: BoardMode;
  /** Points I still need to win. */
  need: number;
  oppNeed: number;
  /** Do I count before the dealer this hand (I'm not on the dealer's side)? */
  countsFirst: boolean;
  endgame: boolean;
  notes: string[];
}

/** Rough extra points the dealer's side expects in a hand (the crib) versus the non-dealer. */
export const DEALER_EDGE: Record<number, number> = { 2: 3.5, 3: 2.5, 4: 2 };

export function boardPosition(s: CribState, p: number): BoardPosition {
  const mySlot = scoreSlot(s.rules, p);
  const myScore = s.scores[mySlot];
  let oppScore = 0;
  for (let i = 0; i < slotCount(s.rules); i++) if (i !== mySlot) oppScore = Math.max(oppScore, s.scores[i]);
  const iDeal = sameSide(s.rules, p, s.dealer);
  const edge = DEALER_EDGE[s.rules.numPlayers];
  const effectiveLead = myScore - oppScore + (iDeal ? edge : -edge);
  const need = s.rules.target - myScore;
  const oppNeed = s.rules.target - oppScore;
  const countsFirst = !iDeal;
  const endgame = Math.min(need, oppNeed) <= 30;
  const mode: BoardMode = effectiveLead >= 8 ? 'defense' : effectiveLead <= -8 ? 'offense' : 'balanced';
  const notes: string[] = [];
  if (mode === 'defense')
    notes.push(
      `Board: you're about ${Math.round(effectiveLead)} ahead, counting the crib. Play defensively. Avoid pegging risks (pairing, counts of 5 or 21) and give the opponent's crib as little as possible.`,
    );
  else if (mode === 'offense')
    notes.push(
      `Board: you're about ${Math.round(-effectiveLead)} behind, counting the crib. Play offensively. Keep the cards that score most, and take pegging chances (play on for runs, pair up) even if that gives some points back.`,
    );
  else notes.push('Board: the scores are close (allowing for the crib), so play for the best average.');
  if (endgame) {
    if (need <= 29)
      notes.push(
        `Endgame: you need ${need} to win.${countsFirst ? " You count before the dealer, so reaching it from pegging plus your hand wins before they count." : " The other side counts first, so they may go out before you get to count."}`,
      );
    if (oppNeed <= 20)
      notes.push(`The opponent needs only ${oppNeed}. Every point you give away in pegging matters, so play tight.`);
  }
  return { myScore, oppScore, effectiveLead, mode, need, oppNeed, countsFirst, endgame, notes };
}
