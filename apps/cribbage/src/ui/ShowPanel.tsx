import { useEffect, useState } from 'react';
import { CardView } from '@tutor/ui';
import { type Card, sortCards } from '../engine/cards';
import type { HandScore } from '../engine/scoring';
import type { CribState, ShowItem } from '../engine/game';
import { seatName } from '../ai/explain';

export function Breakdown({ hs }: { hs: HandScore }) {
  if (!hs.items.length) return <p className="muted">No points: "nineteen" in cribbage slang.</p>;
  return (
    <table className="breakdown">
      <tbody>
        {hs.items.map((it, i) => (
          <tr key={i}>
            <td>{it.text}</td>
            <td className="pts">{it.points}</td>
          </tr>
        ))}
        <tr className="total">
          <td>Total</td>
          <td className="pts">{hs.total}</td>
        </tr>
      </tbody>
    </table>
  );
}

export function HandWithStarter({ cards, starter }: { cards: Card[]; starter: Card | null }) {
  return (
    <div className="card-row">
      {sortCards(cards).map((c) => (
        <CardView key={c} card={c} small />
      ))}
      {starter && (
        <span className="starter-sep">
          + <CardView card={starter} small />
        </span>
      )}
    </div>
  );
}

/** Counting input: the player types what they think the hand is worth. */
export function CountInput({ onSubmit, autoFocus }: { onSubmit: (n: number) => void; autoFocus?: boolean }) {
  const [v, setV] = useState('');
  useEffect(() => setV(''), [onSubmit]);
  return (
    <form
      className="count-input"
      onSubmit={(e) => {
        e.preventDefault();
        const n = parseInt(v, 10);
        if (!Number.isNaN(n) && n >= 0 && n <= 29) onSubmit(n);
      }}
    >
      <label>
        Your count:{' '}
        <input type="number" min={0} max={29} value={v} onChange={(e) => setV(e.target.value)} autoFocus={autoFocus} />
      </label>
      <button className="primary" type="submit" disabled={v === ''}>
        Check
      </button>
    </form>
  );
}

export function ShowPanel({
  s,
  item,
  hs,
  humanCounts,
  claim,
  onClaim,
  onFinish,
  onNext,
}: {
  s: CribState;
  item: ShowItem;
  hs: HandScore;
  humanCounts: boolean;
  claim: number | null;
  onClaim: (n: number) => void;
  onFinish: () => void;
  onNext: () => void;
}) {
  const title = item.isCrib ? `${seatName(s, item.owner) === 'You' ? 'Your' : `${seatName(s, item.owner)}'s`} crib` : `${seatName(s, item.owner) === 'You' ? 'Your' : `${seatName(s, item.owner)}'s`} hand`;
  const reveal = !humanCounts || claim !== null;
  return (
    <div className="panel show-panel">
      <h3>The show: {title}</h3>
      <HandWithStarter cards={item.cards} starter={s.starter} />
      {humanCounts && claim === null && (
        <>
          <p>Count it yourself: fifteens, pairs, runs, flush and nobs.</p>
          <CountInput onSubmit={onClaim} autoFocus />
        </>
      )}
      {reveal && <Breakdown hs={hs} />}
      {humanCounts && claim !== null && (
        <div className={`grade grade-${claim === hs.total ? 'best' : claim > hs.total ? 'inaccuracy' : 'mistake'}`}>
          {claim === hs.total
            ? `Correct: ${hs.total}.`
            : claim > hs.total
              ? `You said ${claim}, but it's ${hs.total}. Over-counting gets corrected; you peg ${hs.total}.`
              : s.rules.muggins
                ? `You said ${claim}, but it's ${hs.total}. Muggins! Your opponent takes the ${hs.total - claim} you missed.`
                : `You said ${claim}, but it's ${hs.total}. You missed ${hs.total - claim}. (With muggins on, your opponent would take them.)`}
        </div>
      )}
      <div className="modal-actions">
        {humanCounts ? (
          claim !== null && (
            <button className="primary" onClick={onFinish}>
              Peg it and continue
            </button>
          )
        ) : (
          <button onClick={onNext}>Next ▶</button>
        )}
      </div>
    </div>
  );
}
