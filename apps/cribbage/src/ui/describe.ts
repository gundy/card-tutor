import { cardLabel, cardValue, sortCards } from '../engine/cards';
import { type Action, type CribState, showScore } from '../engine/game';
import { seatName } from '../ai/explain';

/** Text for a move, e.g. "West: play 7♣ (count 22)". */
export function describeCribAction(s: CribState, a: Action): string {
  if (a.type === 'discard') return `${seatName(s, a.player)}: throw ${sortCards(a.cards).map(cardLabel).join(' ')}`;
  if (a.type === 'play') return `${seatName(s, s.turn)}: play ${cardLabel(a.card)} (count ${s.count + cardValue(a.card)})`;
  const item = s.showOrder[s.showStep];
  return `${seatName(s, item.owner)}: ${item.isCrib ? 'crib' : 'hand'} for ${showScore(s, item).total}`;
}
