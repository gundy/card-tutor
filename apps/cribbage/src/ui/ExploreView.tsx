// "What if?" for cribbage: replay the hand from one of your decisions, try other moves, and compare lines.
import { useMemo, useState } from 'react';
import { BranchList, ExplanationView, type ExploreAdapter, LineView, Modal, useExplorer } from '@tutor/ui';
import { type Card, cardLabel, sortCards } from '../engine/cards';
import { describeCribAction } from './describe';
import { type Action, type CribState, actor, applyAction, discardCount, handSummary } from '../engine/game';
import { type AiLevel, botAction } from '../ai/bots';
import { analyzeDiscard } from '../ai/discard';
import { analyzePeg } from '../ai/pegging';
import { type Explanation, explainDiscard, explainPeg, seatName } from '../ai/explain';
import type { HandLog } from './useCribGame';
import { CribTable } from './CribTable';
import { slotNames } from './Board';
import { HandRecap } from './HandRecap';

const humanToAct = (s: CribState) => (s.phase === 'discard' && !s.discards[0]) || (s.phase === 'play' && s.turn === 0);


export function cribAdapter(level: AiLevel): ExploreAdapter<CribState, Action> {
  return {
    isTerminal: (s) => s.phase === 'handOver' || s.phase === 'gameOver',
    humanToAct,
    botMove: (s) => (s.phase === 'show' ? { type: 'count' } : botAction(s, level, Math.random, actor(s))),
    apply: applyAction,
    actor,
    label: describeCribAction,
    key: (a) => JSON.stringify(a.type === 'discard' ? { ...a, cards: sortCards(a.cards) } : a),
    outcome: (s) => {
      const names = slotNames(s);
      const sums = handSummary(s);
      const parts = sums.map((x, i) => `${names[i]} +${x.cut + x.peg + x.show} (peg ${x.peg})`).join(' · ');
      if (s.phase === 'gameOver') return `${names[s.winner!]} ${s.winner === 0 || s.rules.numPlayers === 4 ? 'win' : 'wins'} the game · ${parts}`;
      if (s.phase !== 'handOver') return `Unfinished · ${parts}`;
      return parts;
    },
  };
}

export function ExploreView({ log, start, level, onClose }: { log: HandLog; start: number; level: AiLevel; onClose: () => void }) {
  const adapter = useMemo(() => cribAdapter(level), [level]);
  const steps = log.decisions.slice(start).map((d) => ({ state: d.state, action: d.action }));
  const ex = useExplorer(adapter, log.decisions[start].state, steps, log.final);
  const [openHands, setOpenHands] = useState(true);
  const [selected, setSelected] = useState<Card[]>([]);
  const [hint, setHint] = useState<{ ex: Explanation; id: number; cards: Card[] } | null>(null);

  const node = ex.nodes[ex.focus];
  const s = node.state;
  const myMove = humanToAct(s) && !ex.busy;
  const tried = node.children.map((c) => ex.nodes[c]).filter((c) => c.human);
  const onLine = new Set(ex.path(ex.leaf).map((n) => n.id));
  const lineChild = tried.find((c) => onLine.has(c.id));
  const k = discardCount(s.rules);
  const marks: { card: Card; kind: 'chosen' | 'best' | 'bad' }[] = [];
  const la = lineChild?.action;
  if (la?.type === 'play') marks.push({ card: la.card, kind: 'chosen' });
  if (la?.type === 'discard' && !selected.length) for (const c of la.cards) marks.push({ card: c, kind: 'chosen' });
  const hintFor = hint && hint.id === ex.focus ? hint : null;

  const pick = (a: Action) => {
    setHint(null);
    setSelected([]);
    void ex.choose(ex.focus, a);
  };
  const onCard = (c: Card) => {
    if (!myMove) return;
    if (s.phase === 'play') pick({ type: 'play', card: c });
    else setSelected((sel) => (sel.includes(c) ? sel.filter((x) => x !== c) : sel.length < k ? [...sel, c] : [...sel.slice(1), c]));
  };
  const askHint = () => {
    if (s.phase === 'discard') {
      const an = analyzeDiscard(s, 0);
      setHint({ ex: explainDiscard(s, 0, an), id: ex.focus, cards: an.best.discard });
    } else {
      const an = analyzePeg(s, 0);
      setHint({ ex: explainPeg(s, 0, an), id: ex.focus, cards: [an.best.card] });
    }
  };
  const showRecap = adapter.isTerminal(s);

  return (
    <Modal wide className="review">
      <div className="review-head">
        <h2>What if…?</h2>
        <label className="check">
          <input type="checkbox" checked={openHands} onChange={(e) => setOpenHands(e.target.checked)} /> Show all hands
        </label>
        <button onClick={onClose}>Back to the game</button>
      </div>
      <p className="explore-note">
        Same deal and starter, same bots. Pick any of your decisions in the line, choose something different, and the
        bots play on as they would have. Your real game isn't changed.
      </p>
      <div className="explore-body">
        <div>
          {showRecap ? (
            <HandRecap s={s} />
          ) : (
            <CribTable
              s={s}
              reveal={s.hands.map((_, p) => p === 0 || openHands)}
              selected={selected}
              onCard={myMove ? onCard : undefined}
              hintCards={hintFor?.cards ?? []}
              marks={marks}
            />
          )}
          <div className="action-bar">
            {ex.busy ? (
              <span className="status">Bots are playing on…</span>
            ) : myMove ? (
              <>
                <span className="explore-prompt">
                  {s.phase === 'discard' ? `Choose ${k} to throw.` : 'Your play.'}
                  {tried.length ? ' Pick the same move to follow that line, or a different one.' : ''}
                </span>
                {s.phase === 'discard' && (
                  <button className="primary" disabled={selected.length !== k} onClick={() => pick({ type: 'discard', player: 0, cards: selected })}>
                    Throw {selected.map(cardLabel).join(' ')}
                  </button>
                )}
                <button onClick={askHint}>Hint</button>
              </>
            ) : adapter.isTerminal(s) ? (
              <span className="status">{adapter.outcome(s)}</span>
            ) : (
              <span className="status">
                {s.phase === 'show' ? 'Counting…' : `${seatName(s, actor(s))} to play.`}{' '}
                {ex.focus === ex.leaf && (
                  <button className="primary" onClick={() => void ex.playOn()}>
                    Play on
                  </button>
                )}
              </span>
            )}
            {tried.length > 0 && myMove && (
              <span className="tried-tag">Tried here: {tried.map((t) => describeCribAction(s, t.action!).replace(/^You: /, '')).join(', ')}</span>
            )}
          </div>
          {hintFor && (
            <div className="panel">
              <ExplanationView ex={hintFor.ex} compact />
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
        </aside>
      </div>
    </Modal>
  );
}
