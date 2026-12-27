import { useCallback, useEffect, useRef, useState } from 'react';
import type { Card } from '../engine/cards';
import { type Action, type HandState, type NumPlayers, legalCards } from '../engine/game';
import type { Analysis } from '../ai/analysis';
import { coachSamples, gradeChoice } from '../ai/analysis';
import { analyzeAsync } from '../ai/client';
import { type DrillType, DRILL_INFO, generateDrill } from '../ai/drills';
import { explain, seatName } from '../ai/explain';
import { Table } from './Table';
import { BidPanel, ExplanationView, StatsTable } from './Coach';

const TYPES: DrillType[] = ['bid1', 'bid2', 'loner', 'discard', 'lead', 'follow'];

interface Drill {
  state: HandState;
  an: Analysis;
}

export function DrillsView() {
  const [types, setTypes] = useState<DrillType[]>(['bid1', 'bid2', 'lead', 'follow']);
  const [numPlayers, setNumPlayers] = useState<NumPlayers>(4);
  const [stickDealer, setStickDealer] = useState(false);
  const [drill, setDrill] = useState<Drill | null>(null);
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<Action | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [score, setScore] = useState({ n: 0, good: 0, lost: 0 });
  const gen = useRef(0);

  const next = useCallback(async () => {
    const my = ++gen.current;
    setLoading(true);
    setAnswer(null);
    setShowAll(false);
    for (let tries = 0; tries < 10; tries++) {
      const type = types[Math.floor(Math.random() * types.length)];
      const st = generateDrill(type, numPlayers, stickDealer, Math.random);
      if (!st) continue;
      const an = await analyzeAsync(st, coachSamples(st));
      if (my !== gen.current) return;
      const spread = an.best.ev - an.options[an.options.length - 1].ev;
      // Skip positions where the choice hardly matters.
      if (an.options.length < 2 || (spread < 0.25 && tries < 9)) continue;
      setDrill({ state: st, an });
      break;
    }
    setLoading(false);
  }, [types, numPlayers, stickDealer]);

  useEffect(() => {
    if (!drill && !loading && types.length) next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = (a: Action) => {
    if (!drill || answer) return;
    setAnswer(a);
    const g = gradeChoice(drill.an, a);
    setScore((s) => ({ n: s.n + 1, good: s.good + (g.grade === 'best' || g.grade === 'good' ? 1 : 0), lost: s.lost + g.loss }));
  };

  const toggleType = (t: DrillType) =>
    setTypes((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : [...ts, t]));

  const s = drill?.state;
  const ex = drill && answer ? explain(drill.state, drill.an, answer) : null;
  const best = drill?.an.best.action;
  const marks: { card: Card; kind: 'chosen' | 'best' | 'bad' }[] = [];
  if (answer && best && (answer.type === 'play' || answer.type === 'discard')) {
    if ((best.type === 'play' || best.type === 'discard') && best.card !== answer.card) {
      marks.push({ card: best.card, kind: 'best' }, { card: answer.card, kind: 'bad' });
    } else marks.push({ card: answer.card, kind: 'chosen' });
  }

  return (
    <div className="drills-view">
      <div className="drill-config panel">
        <h3>Drills</h3>
        <p className="muted">
          You get a position and pick the best move. The grade comes from the expert analysis, which deals out the
          cards you can't see many times.
        </p>
        <div className="drill-types">
          {TYPES.map((t) => (
            <label key={t} className="check" title={DRILL_INFO[t].blurb}>
              <input type="checkbox" checked={types.includes(t)} onChange={() => toggleType(t)} />
              {DRILL_INFO[t].label}
            </label>
          ))}
        </div>
        <div className="drill-opts">
          <label>
            Players{' '}
            <select value={numPlayers} onChange={(e) => setNumPlayers(Number(e.target.value) as NumPlayers)}>
              <option value={4}>4 (partners)</option>
              <option value={3}>3 (cutthroat)</option>
              <option value={2}>2</option>
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={stickDealer} onChange={(e) => setStickDealer(e.target.checked)} /> Stick the dealer
          </label>
          <button className="primary" onClick={next} disabled={loading || !types.length}>
            {loading ? 'Finding a position…' : drill ? 'Next drill' : 'Start'}
          </button>
          {types.includes('loner') && numPlayers !== 4 && <span className="muted">Loner drills always use 4 players.</span>}
        </div>
        {score.n > 0 && (
          <p className="tally">
            Score: {score.good}/{score.n} best or good ({Math.round((score.good / score.n) * 100)}%) · average cost{' '}
            {(score.lost / score.n).toFixed(2)} pts per decision
          </p>
        )}
      </div>

      {s && drill && (
        <div className="drill-body">
          <div className="main-col">
            <div className="drill-prompt">
              {s.phase === 'bid1' || s.phase === 'bid2'
                ? 'Your bid. What do you do?'
                : s.phase === 'discard'
                  ? 'You\'re the dealer and picked up the up card. Which card do you bury?'
                  : 'Your play. Which card?'}
              <label className="check">
                <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show all
                hands
              </label>
            </div>
            <Table
              state={s}
              reveal={s.hands.map((_, p) => p === 0 || showAll || !!answer)}
              onPlay={answer ? undefined : (c) => choose(s.phase === 'discard' ? { type: 'discard', card: c } : { type: 'play', card: c })}
              playable={answer ? [] : s.phase === 'discard' ? s.hands[0] : s.phase === 'play' ? legalCards(s, 0) : []}
              marks={marks}
            />
            {!answer && (s.phase === 'bid1' || s.phase === 'bid2') && <BidPanel state={s} onAction={choose} />}
            {s.bids.length > 0 && (
              <p className="muted">
                Bidding so far:{' '}
                {s.bids
                  .map((b) => `${seatName(s, b.player)} ${b.action.type === 'pass' ? 'passed' : 'bid'}`)
                  .join(', ')}
              </p>
            )}
          </div>
          <aside className="side-col">
            {ex ? (
              <div className="panel coach">
                <ExplanationView ex={ex} />
                <StatsTable an={drill.an} chosen={answer!} />
                <button className="primary" onClick={next}>
                  Next drill
                </button>
              </div>
            ) : (
              <div className="panel">
                <p className="muted">Make your choice. The coach explains it afterwards.</p>
              </div>
            )}
          </aside>
        </div>
      )}
      {!drill && !loading && <p className="muted">Choose at least one drill type and press Start.</p>}
    </div>
  );
}
