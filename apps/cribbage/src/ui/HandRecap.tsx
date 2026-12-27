// How a hand played out: discards, every pegging count, and the show.
import { CardView } from '@tutor/ui';
import { cardLabel, sortCards } from '../engine/cards';
import { type CribState, handSummary, showScore } from '../engine/game';
import { seatName } from '../ai/explain';
import { slotNames } from './Board';
import { Breakdown, HandWithStarter } from './ShowPanel';

export function HandRecap({ s }: { s: CribState }) {
  const names = slotNames(s);
  const sums = handSummary(s);
  const seqs = [...new Set(s.plays.map((p) => p.sequence))];
  return (
    <div className="recap">
      <div className="recap-cols">
        <section>
          <h3>Discards</h3>
          {s.dealt.map((d, p) => (
            <div key={p} className="recap-row">
              <span className="who">{seatName(s, p)}</span>
              {sortCards(d).map((c) => (
                <CardView key={c} card={c} small dim={!!s.discards[p]?.includes(c)} highlight={s.discards[p]?.includes(c) ? 'chosen' : null} />
              ))}
              {s.discards[p] && <span className="muted"> threw {sortCards(s.discards[p]!).map(cardLabel).join(' ')}</span>}
            </div>
          ))}
          {s.cribExtra.length > 0 && <p className="muted">Dealt straight to the crib: {s.cribExtra.map(cardLabel).join(' ')}</p>}
          {s.starter && (
            <p>
              Starter: <strong>{cardLabel(s.starter)}</strong>
            </p>
          )}
        </section>
        <section>
          <h3>Pegging</h3>
          {seqs.length === 0 && <p className="muted">No cards played.</p>}
          {seqs.map((q) => (
            <div key={q} className="peg-seq">
              {s.plays
                .filter((p) => p.sequence === q)
                .map((p, i) => (
                  <span key={i} className={`peg-play ${p.points ? 'scored' : ''}`} title={`${seatName(s, p.player)} → ${p.count}`}>
                    <CardView card={p.card} small />
                    <small>
                      {seatName(s, p.player)} · {p.count}
                      {p.points ? ` · +${p.points}` : ''}
                    </small>
                  </span>
                ))}
            </div>
          ))}
          <ul className="peg-events">
            {s.events
              .filter((e) => e.phase !== 'show')
              .map((e, i) => (
                <li key={i}>
                  {seatName(s, e.player)} +{e.points}: {e.text}
                </li>
              ))}
          </ul>
        </section>
      </div>
      {s.showOrder.length > 0 && (
        <section>
          <h3>The show</h3>
          <div className="show-grid">
            {s.showOrder.slice(0, s.phase === 'handOver' ? undefined : s.showStep).map((it, i) => (
              <div key={i} className="show-item">
                <strong>
                  {seatName(s, it.owner)} {it.isCrib ? 'crib' : 'hand'}
                </strong>
                <HandWithStarter cards={it.cards} starter={s.starter} />
                <Breakdown hs={showScore(s, it)} />
              </div>
            ))}
          </div>
        </section>
      )}
      <table className="stats-table recap-totals">
        <thead>
          <tr>
            <th />
            <th>Cut</th>
            <th>Pegging</th>
            <th>Show</th>
            <th>Total</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          {names.map((nm, i) => (
            <tr key={i}>
              <td>{nm}</td>
              <td>{sums[i].cut}</td>
              <td>{sums[i].peg}</td>
              <td>{sums[i].show}</td>
              <td>{sums[i].cut + sums[i].peg + sums[i].show}</td>
              <td>{s.scores[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
