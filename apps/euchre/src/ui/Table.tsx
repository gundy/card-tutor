import type { Card } from '../engine/cards';
import { SUIT_NAME, SUIT_SYMBOL, isRed, sortHand } from '../engine/cards';
import { type HandState, type Trick, currentTrick, isMakerSide } from '../engine/game';
import { seatName } from '../ai/explain';
import { CardView } from './CardView';
import { WonPile } from './Tricks';

export const seatPositions = (n: number): string[] =>
  n === 4 ? ['bottom', 'left', 'top', 'right'] : n === 3 ? ['bottom', 'left', 'right'] : ['bottom', 'top'];

interface Props {
  state: HandState;
  /** Show each seat's cards face up? */
  reveal: boolean[];
  onPlay?: (c: Card) => void;
  /** Cards the human may click. */
  playable?: Card[];
  hintCard?: Card | null;
  /** Completed trick to keep showing (between tricks). */
  shownTrick?: Trick | null;
  /** Cards to mark in hands (e.g. review: card actually played / best card). */
  marks?: { card: Card; kind: 'chosen' | 'best' | 'bad' }[];
  onTableClick?: () => void;
}

function bidText(s: HandState, p: number): string | null {
  const round = s.phase === 'bid1' ? 1 : s.phase === 'bid2' ? 2 : null;
  const last = [...s.bids].reverse().find((b) => b.player === p && (round === null || b.round === round));
  if (!last) return null;
  const a = last.action;
  if (a.type === 'pass') return round === null ? null : 'Pass';
  if (a.type === 'order') return p === s.dealer ? `Picked up${a.alone ? ' — alone!' : ''}` : `Ordered up${a.alone ? ' — alone!' : ''}`;
  return `${SUIT_NAME[a.suit]}${a.alone ? ' — alone!' : ''}`;
}

export function Table({ state: s, reveal, onPlay, playable, hintCard, shownTrick, marks, onTableClick }: Props) {
  const n = s.rules.numPlayers;
  const pos = seatPositions(n);
  const trick = shownTrick ?? currentTrick(s);
  const bidding = s.phase === 'bid1' || s.phase === 'bid2' || s.phase === 'passedOut';

  return (
    <div className={`table players-${n}`} onClick={onTableClick}>
      {pos.map((where, p) => {
        const hand = sortHand(s.hands[p], s.trump);
        const out = p === s.sittingOut;
        const isTurn = s.turn === p && s.phase !== 'handOver';
        const human = p === 0;
        const bubble = bidText(s, p);
        return (
          <div key={p} className={`seat seat-${where} ${isTurn ? 'turn' : ''} ${out ? 'out' : ''}`}>
            <div className="seat-label">
              <span className="name">{seatName(s, p)}</span>
              {p === s.dealer && <span className="chip dealer" title="Dealer">D</span>}
              {s.maker === p && <span className="chip maker" title="Named trump">{s.alone ? 'Alone' : 'Maker'}</span>}
              {out && <span className="chip out">Sitting out</span>}
            </div>
            {bubble && bidding && <div className="bubble">{bubble}</div>}
            {!bidding && !out && <WonPile s={s} player={p} hide={shownTrick} />}
            <div className={`hand ${human ? 'human' : ''}`}>
              {hand.map((c) => {
                const mark = marks?.find((m) => m.card === c);
                const canPlay = human && !!onPlay && !!playable?.includes(c);
                return (
                  <CardView
                    key={c}
                    card={c}
                    faceDown={!reveal[p]}
                    small={!human}
                    trump={s.trump}
                    onClick={canPlay ? () => onPlay!(c) : undefined}
                    disabled={human && !!onPlay && !canPlay}
                    highlight={mark ? mark.kind : hintCard === c ? 'hint' : null}
                  />
                );
              })}
            </div>
          </div>
        );
      })}

      <div className="center">
        {bidding && (
          <div className="upcard">
            <CardView card={s.upCard} dim={s.phase !== 'bid1'} />
            <div className="caption">{s.phase === 'bid1' ? 'Up card' : 'Turned down'}</div>
          </div>
        )}
        {!bidding && s.trump && (
          <div className={`trump-indicator ${isRed(s.trump) ? 'red' : ''}`} title="Trump">
            {SUIT_SYMBOL[s.trump]}
            <small>trump</small>
          </div>
        )}
        {!bidding && trick && (
          <div className="trick">
            {trick.plays.map((pc) => (
              <div key={pc.player} className={`trick-card from-${pos[pc.player]} ${trick.winner === pc.player ? 'winner' : ''}`}>
                <CardView card={pc.card} trump={s.trump} />
              </div>
            ))}
          </div>
        )}
        {!bidding && s.phase !== 'handOver' && s.maker !== null && (
          <div className="side-tricks">
            {n === 4
              ? `Your team ${s.tricks.filter((t) => t.winner !== null && t.winner % 2 === 0).length} — Them ${s.tricks.filter((t) => t.winner !== null && t.winner % 2 === 1).length}`
              : `Makers ${s.tricks.filter((t) => t.winner !== null && isMakerSide(s, t.winner)).length} — Defenders ${s.tricks.filter((t) => t.winner !== null && !isMakerSide(s, t.winner)).length}`}
          </div>
        )}
      </div>
    </div>
  );
}
