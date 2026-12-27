// "What if?" for euchre: replay the hand from one of your decisions, try other moves, and compare lines.
import { useMemo, useState } from 'react';
import { BranchList, type ExploreAdapter, LineView, useExplorer } from '@tutor/ui';
import { type Card } from '../engine/cards';
import { type Action, type HandState, applyAction, completedTricks, describeAction, handResult, legalCards, sameAction } from '../engine/game';
import { type AiLevel, analyzeAsync, botAction } from '../ai/client';
import { coachSamples, type Analysis } from '../ai/analysis';
import { type Explanation, explain, seatName } from '../ai/explain';
import type { HandRecord } from './useGame';
import { Table } from './Table';
import { BidPanel, ExplanationView } from './Coach';
import { TrickHistory } from './Tricks';

const ACTIVE = ['bid1', 'bid2', 'discard', 'play'];

export function euchreAdapter(level: AiLevel): ExploreAdapter<HandState, Action> {
  return {
    isTerminal: (s) => s.phase === 'handOver' || s.phase === 'passedOut',
    humanToAct: (s) => s.turn === 0 && ACTIVE.includes(s.phase),
    botMove: (s) => botAction(s, level),
    apply: applyAction,
    actor: (s) => s.turn,
    label: (s, a) => `${seatName(s, s.turn)}: ${describeAction(a, s)}`,
    key: (a) => JSON.stringify(a),
    outcome: (s) => {
      if (s.phase === 'passedOut') return 'Passed out';
      if (s.phase !== 'handOver') return `Unfinished (trick ${completedTricks(s).length + 1})`;
      const r = handResult(s);
      const team = s.rules.numPlayers === 4 ? ['Your team', 'Them'] : [...Array(s.rules.numPlayers).keys()].map((p) => seatName(s, p));
      const pts = r.points.map((p, i) => (p ? `${team[i]} +${p}` : '')).filter(Boolean).join(', ');
      return `${seatName(s, s.maker!)}${s.alone ? ' alone' : ''}: ${r.makerTricks} tricks · ${pts}`;
    },
  };
}

export function ExploreView({ record, start, level, onClose }: { record: HandRecord; start: number; level: AiLevel; onClose: () => void }) {
  const adapter = useMemo(() => euchreAdapter(level), [level]);
  const steps = record.decisions.slice(start).map((d) => ({ state: d.state, action: d.action }));
  const ex = useExplorer(adapter, record.decisions[start].state, steps, record.final);
  const [openHands, setOpenHands] = useState(true);
  const [hint, setHint] = useState<{ ex: Explanation; an: Analysis; id: number } | null>(null);
  const [hintBusy, setHintBusy] = useState(false);

  const node = ex.nodes[ex.focus];
  const s = node.state;
  const myMove = adapter.humanToAct(s);
  const tried = node.children.map((c) => ex.nodes[c]).filter((c) => c.human);
  const onLine = new Set(ex.path(ex.leaf).map((n) => n.id));
  const lineChild = tried.find((c) => onLine.has(c.id));
  // Show the trick just completed by the move that led here.
  const parent = node.parent === null ? null : ex.nodes[node.parent];
  const justDone = parent && completedTricks(s).length > completedTricks(parent.state).length ? completedTricks(s).at(-1)! : null;
  const marks: { card: Card; kind: 'chosen' | 'best' | 'bad' }[] = [];
  if (lineChild && (lineChild.action!.type === 'play' || lineChild.action!.type === 'discard')) marks.push({ card: lineChild.action!.card, kind: 'chosen' });
  const hintFor = hint && hint.id === ex.focus ? hint : null;
  if (hintFor && (hintFor.an.best.action.type === 'play' || hintFor.an.best.action.type === 'discard'))
    marks.push({ card: hintFor.an.best.action.card, kind: 'best' });

  const pick = (a: Action) => {
    setHint(null);
    void ex.choose(ex.focus, a);
  };
  const askHint = async () => {
    setHintBusy(true);
    const an = await analyzeAsync(s, coachSamples(s));
    setHint({ ex: explain(s, an), an, id: ex.focus });
    setHintBusy(false);
  };

  return (
    <div className="modal-backdrop review">
      <div className="modal wide">
        <div className="review-head">
          <h2>What if…?</h2>
          <label className="check">
            <input type="checkbox" checked={openHands} onChange={(e) => setOpenHands(e.target.checked)} /> Show all hands
          </label>
          <button onClick={onClose}>Back to the game</button>
        </div>
        <p className="explore-note">
          Same deal, same bots. Pick any of your decisions in the line, choose a different move, and the bots play on as
          they would have. Your real game isn't changed.
        </p>
        <div className="explore-body">
          <div>
            <Table
              state={s}
              reveal={s.hands.map((_, p) => p === 0 || openHands || s.phase === 'handOver')}
              onPlay={myMove && !ex.busy && (s.phase === 'play' || s.phase === 'discard') ? (c) => pick(s.phase === 'discard' ? { type: 'discard', card: c } : { type: 'play', card: c }) : undefined}
              playable={myMove ? (s.phase === 'discard' ? s.hands[0] : s.phase === 'play' ? legalCards(s, 0) : []) : []}
              marks={marks}
              shownTrick={justDone}
            />
            <div className="action-bar">
              {ex.busy ? (
                <span className="status">Bots are playing on…</span>
              ) : myMove ? (
                <>
                  <span className="explore-prompt">
                    {tried.length ? 'Your decision: pick the same move to follow that line, or a different one.' : 'Your decision.'}
                  </span>
                  {(s.phase === 'bid1' || s.phase === 'bid2') && (
                    <BidPanel state={s} onAction={pick} hint={lineChild?.action ?? null} />
                  )}
                  <button onClick={askHint} disabled={hintBusy}>
                    {hintBusy ? 'Thinking…' : 'Hint'}
                  </button>
                </>
              ) : adapter.isTerminal(s) ? (
                <span className="status">{adapter.outcome(s)}</span>
              ) : (
                <span className="status">
                  {seatName(s, s.turn)} to play.{' '}
                  {ex.focus === ex.leaf && (
                    <button className="primary" onClick={() => void ex.playOn()}>
                      Play on
                    </button>
                  )}
                </span>
              )}
              {tried.length > 0 && myMove && (
                <span className="tried-tag">
                  Tried here: {tried.map((t) => describeAction(t.action!, s)).join(', ')}
                </span>
              )}
            </div>
            {hintFor && (
              <div className="panel">
                <ExplanationView ex={hintFor.ex} an={hintFor.an} compact />
                {tried.some((t) => sameAction(t.action!, hintFor.an.best.action)) && <p className="muted">You've already tried the recommended move here.</p>}
              </div>
            )}
          </div>
          <aside className="side-col">
            <div className="panel">
              <h3>This line</h3>
              <LineView ex={ex} />
              <p>
                <strong>Outcome:</strong> {adapter.outcome(ex.nodes[ex.leaf].state)}
              </p>
            </div>
            <div className="panel">
              <h3>Lines explored</h3>
              <BranchList ex={ex} adapter={adapter} />
            </div>
            <TrickHistory s={s} />
          </aside>
        </div>
      </div>
    </div>
  );
}
