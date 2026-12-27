import { CardView } from '@tutor/ui';
import { type Card, sortCards } from '../engine/cards';
import { type CribState, canPlay } from '../engine/game';
import { seatName } from '../ai/explain';

export const seatPositions = (n: number): string[] =>
  n === 4 ? ['bottom', 'left', 'top', 'right'] : n === 3 ? ['bottom', 'left', 'right'] : ['bottom', 'top'];

interface Props {
  s: CribState;
  reveal: boolean[];
  selected?: Card[];
  onCard?: (c: Card) => void;
  hintCards?: Card[];
  marks?: { card: Card; kind: 'chosen' | 'best' | 'bad' }[];
}

export function CribTable({ s, reveal, selected = [], onCard, hintCards = [], marks = [] }: Props) {
  const n = s.rules.numPlayers;
  const pos = seatPositions(n);
  const showing = s.phase === 'show' || s.phase === 'handOver';
  const current = s.phase === 'show' ? s.showOrder[s.showStep] : null;
  return (
    <div className={`table crib-table players-${n}`}>
      {pos.map((where, p) => {
        const human = p === 0;
        // During discard show the full deal; in play the unplayed cards; in the show the kept hand.
        const midPlay = s.phase === 'play' || (s.phase === 'gameOver' && s.showOrder.length === 0 && s.toPlay.length > 0);
        const cards = midPlay ? s.toPlay[p] : s.hands[p];
        const shown = sortCards(cards);
        const isTurn = (s.phase === 'play' && s.turn === p) || (current && !current.isCrib && current.owner === p);
        const played = s.plays.filter((pr) => pr.player === p);
        return (
          <div key={p} className={`seat seat-${where} ${isTurn ? 'turn' : ''}`}>
            <div className="seat-label">
              <span className="name">{seatName(s, p)}</span>
              {p === s.dealer && <span className="chip dealer" title="Dealer (owns the crib)">Dealer</span>}
              {s.phase === 'discard' && s.discards[p] && <span className="chip">discarded</span>}
              {s.phase === 'play' && s.saidGo[p] && s.toPlay[p].length > 0 && <span className="chip go">Go</span>}
            </div>
            <div className={`hand ${human ? 'human' : ''}`}>
              {shown.map((c) => {
                const clickable =
                  human && !!onCard && ((s.phase === 'discard' && !s.discards[0]) || (s.phase === 'play' && s.turn === 0 && canPlay(s, 0, c)));
                const mark = marks.find((m) => m.card === c);
                return (
                  <CardView
                    key={c}
                    card={c}
                    faceDown={!reveal[p] && !showing}
                    small={!human}
                    onClick={clickable ? () => onCard!(c) : undefined}
                    disabled={human && !!onCard && s.phase === 'play' && s.turn === 0 && !canPlay(s, 0, c)}
                    highlight={mark ? mark.kind : selected.includes(c) ? 'selected' : hintCards.includes(c) ? 'hint' : null}
                  />
                );
              })}
            </div>
            {s.phase === 'play' && played.length > 0 && (
              <div className="played-row" title="Cards this player has played">
                {played.map((pr) => (
                  <CardView key={pr.card} card={pr.card} small dim={pr.sequence !== s.sequence} />
                ))}
              </div>
            )}
          </div>
        );
      })}

      <div className="center crib-center">
        <div className="deck-area">
          <div className="pile">
            {s.starter ? <CardView card={s.starter} /> : <CardView faceDown />}
            <div className="caption">Starter</div>
          </div>
          <div className="pile">
            {showing && current?.isCrib ? (
              <div className="crib-cards">
                {sortCards(s.crib).map((c) => (
                  <CardView key={c} card={c} small />
                ))}
              </div>
            ) : (
              <div className="crib-stack">
                {[...Array(Math.max(s.crib.length, s.discards.flat().filter(Boolean).length + s.cribExtra.length))].map((_, i) => (
                  <CardView key={i} faceDown small />
                ))}
              </div>
            )}
            <div className="caption">{seatName(s, s.dealer) === 'You' ? 'Your crib' : `${seatName(s, s.dealer)}'s crib`}</div>
          </div>
        </div>
        {s.phase === 'play' && (
          <div className="count-area">
            <div className="count">
              <small>Count</small>
              {s.count}
            </div>
            <div className="seq">
              {s.seq.map((c, i) => (
                <CardView key={c + i} card={c} small />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
