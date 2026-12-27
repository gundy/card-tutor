import { useEffect, useState } from 'react';
import { ExplanationView, MistakeBanner, Modal, Panel, signed } from '@tutor/ui';
import { type Card, cardLabel, sortCards } from '../engine/cards';
import { type CribState, discardCount, scoreSlot } from '../engine/game';
import { seatName } from '../ai/explain';
import { AI_LEVEL_LABEL } from '../ai/bots';
import { boardPosition } from '../ai/board';
import type { DiscardAnalysis } from '../ai/discard';
import type { PegAnalysis } from '../ai/pegging';
import type { CribGame } from './useCribGame';
import { Board, slotNames } from './Board';
import { CribTable } from './CribTable';
import { ShowPanel } from './ShowPanel';
import { SettingsPanel } from './SettingsPanel';
import { DecisionList, HandRecap } from './HandRecap';
import { ExploreView } from './ExploreView';
import type { HandLog } from './useCribGame';

function DiscardTable({ an, chosen }: { an: DiscardAnalysis; chosen?: Card[] }) {
  const isChosen = (d: Card[]) => !!chosen && d.every((c) => chosen.includes(c));
  return (
    <table className="stats-table">
      <thead>
        <tr>
          <th>Throw</th>
          <th title="Average hand points over every possible starter">Hand</th>
          <th title="Average crib points">Crib</th>
          <th title="Hand ± crib">Net</th>
          {an.endgameNeed !== null && <th title={`Chance the hand reaches ${an.endgameNeed}`}>Reach</th>}
        </tr>
      </thead>
      <tbody>
        {an.options.slice(0, 8).map((o, i) => (
          <tr key={o.discard.join()} className={`${i === 0 ? 'best' : ''} ${isChosen(o.discard) ? 'chosen' : ''}`}>
            <td>{sortCards(o.discard).map(cardLabel).join(' ')}</td>
            <td>{o.handEV.toFixed(1)}</td>
            <td>
              {o.myCrib ? '+' : '−'}
              {o.cribEV.toFixed(1)}
            </td>
            <td>{o.net.toFixed(1)}</td>
            {an.endgameNeed !== null && <td>{Math.round((o.pReach ?? 0) * 100)}%</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PegTable({ an, chosen }: { an: PegAnalysis; chosen?: Card }) {
  return (
    <table className="stats-table">
      <thead>
        <tr>
          <th>Card</th>
          <th title="Your pegging points for the rest of this play">You</th>
          <th title="Opponents' pegging points for the rest of this play">Them</th>
          <th>Net</th>
        </tr>
      </thead>
      <tbody>
        {an.options.map((o, i) => (
          <tr key={o.card} className={`${i === 0 ? 'best' : ''} ${chosen === o.card ? 'chosen' : ''}`}>
            <td>{cardLabel(o.card)}</td>
            <td>{o.mine.toFixed(2)}</td>
            <td>{o.theirs.toFixed(2)}</td>
            <td>{signed(o.ev)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function AnalysisTable({ an, chosen }: { an: DiscardAnalysis | PegAnalysis; chosen?: Card[] | Card }) {
  return 'endgameNeed' in an ? (
    <DiscardTable an={an} chosen={chosen as Card[] | undefined} />
  ) : (
    <PegTable an={an} chosen={chosen as Card | undefined} />
  );
}

function EventLog({ s }: { s: CribState }) {
  if (!s.events.length) return null;
  return (
    <Panel title="Scoring this hand" className="event-log">
      <ol>
        {s.events.map((e, i) => (
          <li key={i}>
            <strong>{seatName(s, e.player)}</strong> +{e.points}: {e.text}
          </li>
        ))}
      </ol>
    </Panel>
  );
}

export function PlayView({ g }: { g: CribGame }) {
  const s = g.game;
  const [showSettings, setShowSettings] = useState(false);
  const [recap, setRecap] = useState<HandLog | null>(null);
  const [explore, setExplore] = useState<{ log: HandLog; start: number } | null>(null);
  // Bots wait while you explore.
  useEffect(() => g.setSuspended(explore !== null), [explore, g.setSuspended]);
  const n = s.rules.numPlayers;
  const k = discardCount(s.rules);
  const reveal = [...Array(n).keys()].map((p) => p === 0 || g.settings.openHands);
  const myDiscardTurn = s.phase === 'discard' && !s.discards[0] && !g.paused;
  const myPegTurn = s.phase === 'play' && s.turn === 0 && !g.paused;
  const hintCards =
    g.hint && g.hint.state === s
      ? 'endgameNeed' in g.hint.an
        ? g.hint.an.best.discard
        : [g.hint.an.best.card]
      : [];
  const board = boardPosition(s, 0);
  const names = slotNames(s);
  const status =
    s.phase === 'discard'
      ? s.discards[0]
        ? 'Waiting for the others to discard…'
        : `Choose ${k} card${k > 1 ? 's' : ''} for ${s.dealer === 0 ? 'your' : n === 4 && s.dealer === 2 ? "your partner's" : `${seatName(s, s.dealer)}'s`} crib.`
      : s.phase === 'play'
        ? s.turn === 0
          ? 'Your play: click a card (it must keep the count at 31 or less).'
          : `${seatName(s, s.turn)} is playing…`
        : s.phase === 'show'
          ? 'The show: each hand is counted, starting left of the dealer, then the crib.'
          : '';

  return (
    <div className="play-view">
      <div className="main-col">
        <div className="scorebar">
          <Board s={s} />
          <div className="score meta">
            {AI_LEVEL_LABEL[g.settings.aiLevel]} bots{s.rules.muggins ? ' · muggins' : ''}
            <button onClick={() => setShowSettings(true)}>Settings</button>
          </div>
        </div>
        <CribTable s={s} reveal={reveal} selected={g.selected} onCard={myDiscardTurn ? g.toggleSelect : myPegTurn ? g.play : undefined} hintCards={hintCards} />
        <div className="action-bar">
          <span className="status">{status}</span>
          {myDiscardTurn && (
            <button className="primary" disabled={g.selected.length !== k} onClick={g.discard}>
              Send {g.selected.length ? g.selected.map(cardLabel).join(' ') : ''} to the crib
            </button>
          )}
        </div>
        {s.phase === 'show' && g.showItem && g.currentShowScore && (
          <ShowPanel
            s={s}
            item={g.showItem}
            hs={g.currentShowScore}
            humanCounts={g.humanCounts}
            claim={g.claim}
            onClaim={g.submitCount}
            onFinish={g.finishCount}
            onNext={g.nextCount}
          />
        )}
      </div>

      <aside className="side-col">
        <Panel title="Coach" className="coach">
          {g.paused && g.feedback && <MistakeBanner onTakeBack={g.takeBack} onContinue={g.resume} />}
          {(myDiscardTurn || myPegTurn) && (
            <button className="primary" onClick={g.requestHint}>
              What should I do?
            </button>
          )}
          {g.hint && g.hint.state === s && (
            <ExplanationView ex={g.hint.ex} compact>
              <AnalysisTable an={g.hint.an} />
            </ExplanationView>
          )}
          {g.feedback && (
            <div className="feedback">
              <h4>Your last decision</h4>
              <ExplanationView ex={g.feedback.ex} compact>
                <details>
                  <summary className="muted">Numbers</summary>
                  <AnalysisTable
                    an={g.feedback.an}
                    chosen={g.feedback.chosen}
                  />
                </details>
              </ExplanationView>
            </div>
          )}
          {!g.settings.liveFeedback && !g.hint && <p className="muted">Live grading is off. Ask for a hint whenever it's your turn.</p>}
          {g.decisions.some((d) => d.player === 0 && d.action.type !== 'count') && !explore && (
            <details className="whatif">
              <summary className="link">What if…? (this hand so far)</summary>
              <DecisionList log={g.currentLog} onExplore={(i) => setExplore({ log: g.currentLog, start: i })} />
            </details>
          )}
          {g.tally.decisions > 0 && (
            <p className="tally">
              This session: {g.tally.good}/{g.tally.decisions} good or best · {g.tally.mistakes} mistake{g.tally.mistakes === 1 ? '' : 's'} · ~
              {g.tally.lost.toFixed(1)} pts given away
            </p>
          )}
        </Panel>
        <Panel title="Board position">
          <ul className="board-notes">
            {board.notes.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </Panel>
        <EventLog s={s} />
        {g.history.length > 0 && (
          <Panel title="Earlier hands">
            <ul className="history">
              {g.history.map((h) => (
                <li key={h.hand}>
                  Hand {h.hand} ({seatName(h.final, h.final.dealer)} dealt){' '}
                  <button className="link" onClick={() => setRecap(h)}>
                    recap
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </aside>

      {s.phase === 'handOver' && !recap && !explore && (
        <Modal wide>
          <h2>Hand {s.handNumber} complete</h2>
          <HandRecap s={s} />
          <DecisionList log={g.currentLog} onExplore={(i) => setExplore({ log: g.currentLog, start: i })} />
          <div className="modal-actions">
            <button className="primary" onClick={g.nextHand}>
              Next hand
            </button>
          </div>
        </Modal>
      )}
      {s.phase === 'gameOver' && !recap && !explore && (
        <Modal wide>
          <h2>{s.winner === scoreSlot(s.rules, 0) ? 'You win!' : `${names[s.winner!]} win${n === 4 ? '' : 's'}`}</h2>
          <p>
            Final: {names.map((nm, i) => `${nm} ${s.scores[i]}`).join(' · ')}
            {Math.min(...s.scores) < 61 ? ' (double skunk!)' : Math.min(...s.scores) < 91 ? ' (skunk!)' : ''}
          </p>
          <HandRecap s={s} />
          <DecisionList log={g.currentLog} onExplore={(i) => setExplore({ log: g.currentLog, start: i })} />
          <div className="modal-actions">
            <button className="primary" onClick={() => g.newMatch()}>
              New game
            </button>
          </div>
        </Modal>
      )}
      {recap && !explore && (
        <Modal wide>
          <h2>Hand {recap.final.handNumber} recap</h2>
          <HandRecap s={recap.final} />
          <DecisionList log={recap} onExplore={(i) => setExplore({ log: recap, start: i })} />
          <div className="modal-actions">
            <button onClick={() => setRecap(null)}>Close</button>
          </div>
        </Modal>
      )}
      {explore && <ExploreView log={explore.log} start={explore.start} level={g.settings.aiLevel} onClose={() => setExplore(null)} />}
      {showSettings && <SettingsPanel g={g} onClose={() => setShowSettings(false)} />}
    </div>
  );
}
