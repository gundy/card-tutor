import { useEffect, useState } from 'react';
import { type Card, type Suit, SUIT_NAME, SUIT_SYMBOL, cardLabel, fullSuit, isRed, SUITS, suitOf } from '../engine/cards';
import { type HandState, legalCards, playedCards, scoreIndex } from '../engine/game';
import { seatName } from '../ai/explain';
import { AI_LEVEL_LABEL } from '../ai/client';
import type { Game, HandRecord } from './useGame';
import { Table } from './Table';
import { BidPanel, ExplanationView } from './Coach';
import { ReviewView } from './ReviewView';
import { SettingsPanel } from './SettingsPanel';
import { TrickHistory } from './Tricks';
import { MistakeBanner } from '@tutor/ui';

function scoreNames(s: HandState): string[] {
  const n = s.rules.numPlayers;
  if (n === 4) return ['You & Partner', 'West & East'];
  return [...Array(n).keys()].map((p) => seatName(s, p));
}

function Tracker({ s }: { s: HandState }) {
  if (!s.trump) return null;
  const played = new Set(playedCards(s));
  const mine = new Set(s.hands[0]);
  const order: Suit[] = [s.trump, ...SUITS.filter((x) => x !== s.trump)];
  return (
    <div className="panel tracker">
      <h3>Card tracker</h3>
      {order.map((suit) => (
        <div key={suit} className="tracker-row">
          <span className={`tracker-suit ${isRed(suit) ? 'red' : ''}`}>{SUIT_SYMBOL[suit]}</span>
          {fullSuit(suit, s.trump!).map((c) => (
            <span
              key={c}
              className={`tracker-card ${played.has(c) ? 'played' : ''} ${mine.has(c) ? 'mine' : ''} ${isRed(suitOf(c)) ? 'red' : ''}`}
              title={played.has(c) ? 'Played' : mine.has(c) ? 'In your hand' : 'Not seen yet'}
            >
              {cardLabel(c)}
            </span>
          ))}
        </div>
      ))}
      <div className="legend">
        <span className="tracker-card mine">mine</span> <span className="tracker-card played">played</span>{' '}
        <span className="tracker-card">unseen</span>
        {s.upCardTaken && <span className="note"> · dealer holds {cardLabel(s.upCard)} unless played</span>}
        {!s.upCardTaken && s.phase === 'play' && <span className="note"> · {cardLabel(s.upCard)} was turned down</span>}
      </div>
    </div>
  );
}

function BidLog({ s }: { s: HandState }) {
  if (!s.bids.length) return null;
  return (
    <div className="panel bidlog">
      <h3>Bidding</h3>
      <ol>
        {s.bids.map((b, i) => (
          <li key={i}>
            <strong>{seatName(s, b.player)}</strong> (round {b.round}):{' '}
            {b.action.type === 'pass'
              ? 'pass'
              : b.action.type === 'order'
                ? `${b.player === s.dealer ? 'picked up' : 'ordered up'} ${cardLabel(s.upCard)}${b.action.alone ? ' — alone' : ''}`
                : `${SUIT_NAME[b.action.suit]}${b.action.alone ? ' — alone' : ''}`}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function PlayView({ game }: { game: Game }) {
  const g = game;
  const s = g.hand;
  const [review, setReview] = useState<HandRecord | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  // Bots wait while you review or explore.
  useEffect(() => g.setSuspended(review !== null), [review, g.setSuspended]);
  const myTurn = s.turn === 0 && ['bid1', 'bid2', 'discard', 'play'].includes(s.phase) && !g.paused;
  const reveal = [...Array(s.rules.numPlayers).keys()].map((p) => p === 0 || g.settings.openHands || s.phase === 'handOver');
  const playable = myTurn && !g.shownTrick ? (s.phase === 'discard' ? s.hands[0] : s.phase === 'play' ? legalCards(s, 0) : []) : [];
  const hintAction = g.hint && g.hint.state === s ? g.hint.an.best.action : null;
  const hintCard = hintAction && (hintAction.type === 'play' || hintAction.type === 'discard') ? hintAction.card : null;
  const onCard = (c: Card) => g.humanAct(s.phase === 'discard' ? { type: 'discard', card: c } : { type: 'play', card: c });
  const names = scoreNames(s);
  const status =
    s.phase === 'handOver'
      ? ''
      : s.phase === 'passedOut'
        ? 'Everyone passed. The deal moves on.'
        : g.paused
          ? 'Paused: review the coach\'s feedback.'
          : myTurn
            ? s.phase === 'play'
              ? 'Your turn: click a card.'
              : s.phase === 'discard'
                ? 'Choose a card to bury.'
                : 'Your bid.'
            : `${seatName(s, s.turn)} is thinking…`;

  return (
    <div className="play-view">
      <div className="main-col">
        <div className="scorebar">
          {names.map((nm, i) => (
            <div key={i} className={`score ${scoreIndex(s.rules, 0) === i ? 'mine' : ''}`}>
              <span>{nm}</span>
              <strong>{g.scores[i]}</strong>
            </div>
          ))}
          <div className="score meta">
            to {s.rules.target} · {AI_LEVEL_LABEL[g.settings.aiLevel]} bots
            {s.rules.stickDealer ? ' · stick the dealer' : ''}
          </div>
          <button onClick={() => setShowSettings(true)}>Settings</button>
        </div>

        <Table
          state={s}
          reveal={reveal}
          onPlay={onCard}
          playable={playable}
          hintCard={hintCard}
          shownTrick={g.shownTrick}
          onTableClick={g.shownTrick ? g.clearShownTrick : undefined}
        />

        <div className="action-bar">
          <span className="status">{status}</span>
          {myTurn && (s.phase === 'bid1' || s.phase === 'bid2' || s.phase === 'discard') && (
            <BidPanel state={s} onAction={g.humanAct} hint={hintAction} />
          )}
          {s.phase === 'passedOut' && <button className="primary" onClick={g.nextHand}>Redeal</button>}
        </div>
      </div>

      <aside className="side-col">
        <div className="panel coach">
          <h3>Coach</h3>
          {g.paused && g.feedback && <MistakeBanner onTakeBack={g.takeBack} onContinue={g.resume} />}
          {myTurn && (
            <button className="primary" onClick={g.requestHint} disabled={g.hintLoading}>
              {g.hintLoading ? 'Thinking…' : 'What should I do?'}
            </button>
          )}
          {g.hint && g.hint.state === s && <ExplanationView ex={g.hint.ex} an={g.hint.an} compact />}
          {g.feedback && (
            <div className="feedback">
              <h4>Your last decision</h4>
              <ExplanationView ex={g.feedback.ex} an={g.feedback.an} compact />
            </div>
          )}
          {g.awaitingFeedback && <p className="muted">Checking your play…</p>}
          {!g.settings.liveFeedback && !g.hint && <p className="muted">Live feedback is off. Ask for a hint, or review the hand when it ends.</p>}
          {g.decisions.some((d) => d.player === 0) && (
            <button className="link" onClick={() => setReview(g.currentRecord)}>
              Review this hand so far / what if…?
            </button>
          )}
          {g.tally.decisions > 0 && (
            <p className="tally">
              This session: {g.tally.best}/{g.tally.decisions} good or best · {g.tally.mistakes} mistake
              {g.tally.mistakes === 1 ? '' : 's'} · ~{g.tally.lost.toFixed(1)} pts given away
            </p>
          )}
        </div>
        <TrickHistory s={s} hide={g.shownTrick} />
        {g.settings.showTracker && <Tracker s={s} />}
        <BidLog s={s} />
        {g.history.some((h) => h.result) && (
          <div className="panel">
            <h3>Earlier hands</h3>
            <ul className="history">
              {g.history
                .filter((h) => h.result)
                .map((h, i) => (
                  <li key={h.id}>
                    Hand {i + 1}: {h.result!.summary}{' '}
                    <button className="link" onClick={() => setReview(h)}>
                      review
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </aside>

      {g.result && !review && (
        <div className="modal-backdrop">
          <div className="modal">
            <h2>{g.result.outcome === 'euchred' ? 'Euchred!' : g.result.outcome === 'march' ? 'March!' : 'Hand made'}</h2>
            <p>
              {seatName(s, s.maker!)} named {SUIT_NAME[s.trump!]}
              {s.alone ? ' and went alone' : ''}. {g.result.summary}
            </p>
            <p>
              {g.result.points
                .map((pt, i) => (pt ? `${names[i]} +${pt}` : ''))
                .filter(Boolean)
                .join(', ')}
            </p>
            <div className="modal-actions">
              <button onClick={() => setReview(g.currentRecord)}>Review this hand</button>
              <button className="primary" onClick={g.nextHand}>
                Next hand
              </button>
            </div>
          </div>
        </div>
      )}

      {g.gameOver !== null && (
        <div className="modal-backdrop">
          <div className="modal">
            <h2>{g.gameOver === scoreIndex(s.rules, 0) ? 'You win!' : `${names[g.gameOver]} win${s.rules.numPlayers === 4 ? '' : 's'}`}</h2>
            <p>Final score: {names.map((nm, i) => `${nm} ${g.scores[i]}`).join(' · ')}</p>
            <div className="modal-actions">
              {g.history.at(-1) && <button onClick={() => setReview(g.history.at(-1)!)}>Review last hand</button>}
              <button className="primary" onClick={() => g.newGame()}>
                New game
              </button>
            </div>
          </div>
        </div>
      )}

      {review && <ReviewView record={review} onClose={() => setReview(null)} aiLevel={g.settings.aiLevel} />}
      {showSettings && <SettingsPanel game={g} onClose={() => setShowSettings(false)} />}
    </div>
  );
}
