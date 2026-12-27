import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card } from '../engine/cards';
import { SUIT_NAME, cardLabel, sortHand } from '../engine/cards';
import { describeAction, handResult } from '../engine/game';
import type { Analysis } from '../ai/analysis';
import { coachSamples, gradeChoice, GRADE_LABEL } from '../ai/analysis';
import { analyzeAsync } from '../ai/client';
import { explain, seatName } from '../ai/explain';
import type { HandRecord } from './useGame';
import { Table } from './Table';
import { ExplanationView } from './Coach';
import { CardView } from './CardView';
import { TrickHistory } from './Tricks';
import { ExploreView } from './ExploreView';
import type { AiLevel } from '../ai/client';

export function ReviewView({ record, onClose, aiLevel }: { record: HandRecord; onClose: () => void; aiLevel: AiLevel }) {
  const [exploreFrom, setExploreFrom] = useState<number | null>(null);
  const { decisions, final } = record;
  const [idx, setIdx] = useState(0);
  const [analyses, setAnalyses] = useState<Record<number, Analysis>>({});
  const [onlyMine, setOnlyMine] = useState(false);
  const requested = useRef(new Set<number>());

  const visible = useMemo(
    () => decisions.map((d, i) => ({ d, i })).filter(({ d }) => !onlyMine || d.player === 0),
    [decisions, onlyMine],
  );

  const request = (i: number) => {
    if (requested.current.has(i)) return;
    requested.current.add(i);
    analyzeAsync(decisions[i].state, coachSamples(decisions[i].state)).then((an) =>
      setAnalyses((a) => ({ ...a, [i]: an })),
    );
  };

  // Analyse all of the human's decisions up front (they're queued in the worker).
  useEffect(() => {
    decisions.forEach((d, i) => d.player === 0 && request(i));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decisions]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setIdx((x) => Math.min(x + 1, decisions.length));
      if (e.key === 'ArrowLeft') setIdx((x) => Math.max(x - 1, 0));
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [decisions.length, onClose]);

  const atEnd = idx >= decisions.length;
  const d = atEnd ? null : decisions[idx];
  const an = d ? analyses[idx] : undefined;
  const ex = d && an ? explain(d.state, an, d.action) : null;
  const st = d ? d.state : final;
  const reveal = st.hands.map(() => true);
  const marks: { card: Card; kind: 'chosen' | 'best' | 'bad' }[] = [];
  if (d && (d.action.type === 'play' || d.action.type === 'discard')) {
    const best = an?.best.action;
    const bestCard = best && (best.type === 'play' || best.type === 'discard') ? best.card : null;
    const g = an ? gradeChoice(an, d.action) : null;
    if (bestCard && bestCard !== d.action.card) marks.push({ card: bestCard, kind: 'best' });
    marks.push({ card: d.action.card, kind: g && g.grade !== 'best' && g.grade !== 'good' ? 'bad' : 'chosen' });
  }
  const res = final.phase === 'handOver' ? handResult(final) : null;

  const step = (dir: 1 | -1) => {
    const pos = visible.findIndex(({ i }) => i === idx);
    if (dir === 1) {
      const nxt = visible.find(({ i }) => i > idx);
      setIdx(nxt ? nxt.i : decisions.length);
    } else {
      const prev = [...visible].reverse().find(({ i }) => i < idx);
      setIdx(prev ? prev.i : pos <= 0 ? (visible[0]?.i ?? 0) : idx);
    }
  };

  if (exploreFrom !== null)
    return <ExploreView record={record} start={exploreFrom} level={aiLevel} onClose={() => setExploreFrom(null)} />;

  return (
    <div className="modal-backdrop review">
      <div className="modal wide">
        <div className="review-head">
          <h2>Hand review</h2>
          <label>
            <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Only my decisions
          </label>
          <button onClick={onClose}>Close</button>
        </div>
        <div className="review-body">
          <div className="review-left">
            <div className="dealt">
              <strong>As dealt</strong> (up card {cardLabel(final.upCard)}
              {final.discarded ? `, dealer buried ${cardLabel(final.discarded)}` : ''})
              {final.dealtHands.map((h, p) => (
                <div key={p} className="dealt-row">
                  <span>{seatName(final, p)}</span>
                  {sortHand(h, final.trump).map((c) => (
                    <CardView key={c} card={c} small trump={final.trump} />
                  ))}
                </div>
              ))}
            </div>
            <Table state={st} reveal={reveal} marks={marks} />
            <div className="review-nav">
              <button onClick={() => step(-1)} disabled={idx === 0}>
                ◀ Prev
              </button>
              <span>
                {atEnd ? 'End of hand' : `Decision ${idx + 1} of ${decisions.length}`}
              </span>
              <button onClick={() => step(1)} disabled={atEnd}>
                Next ▶
              </button>
            </div>
          </div>
          <div className="review-right">
            {d ? (
              <>
                <h3>
                  {seatName(d.state, d.player)}: {describeAction(d.action, d.state)}
                </h3>
                {d.player === 0 && (
                  <button onClick={() => setExploreFrom(idx)}>What if I'd played differently here?</button>
                )}
                {d.player !== 0 && <p className="muted">Shown from {seatName(d.state, d.player)}'s seat, using only what they could see.</p>}
                {ex && an ? (
                  <ExplanationView ex={ex} an={an} />
                ) : requested.current.has(idx) ? (
                  <p className="muted">Analysing…</p>
                ) : (
                  <button onClick={() => request(idx)}>Analyse this decision</button>
                )}
              </>
            ) : (
              <>
                <h3>Result</h3>
                {res ? (
                  <p>
                    {seatName(final, final.maker!)} named {SUIT_NAME[final.trump!]}
                    {final.alone ? ' alone' : ''}. {res.summary}
                  </p>
                ) : (
                  <p>The hand was passed out or is unfinished.</p>
                )}
              </>
            )}
            <TrickHistory s={st} />
            <h3>Your decisions</h3>
            <ol className="decision-list">
              {decisions.map((dd, i) =>
                dd.player !== 0 ? null : (
                  <li key={i} className={i === idx ? 'current' : ''}>
                    <button className="link" onClick={() => setIdx(i)}>
                      {describeAction(dd.action, dd.state)}
                    </button>{' '}
                    {analyses[i] ? (
                      <GradeTag an={analyses[i]} i={i} decisions={decisions} />
                    ) : (
                      <span className="muted">…</span>
                    )}{' '}
                    <button className="link" onClick={() => setExploreFrom(i)} title="Replay from here with a different move">
                      what if…?
                    </button>
                  </li>
                ),
              )}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

function GradeTag({ an, i, decisions }: { an: Analysis; i: number; decisions: HandRecord['decisions'] }) {
  const g = gradeChoice(an, decisions[i].action);
  return (
    <span className={`grade-tag grade-${g.grade}`}>
      {GRADE_LABEL[g.grade]}
      {g.grade !== 'best' ? ` (−${g.loss.toFixed(2)}; best: ${an.best.label})` : ''}
    </span>
  );
}
