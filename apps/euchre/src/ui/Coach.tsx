import { useState } from 'react';
import { ExplanationView as SharedExplanationView } from '@tutor/ui';
import { type Action, type HandState, describeAction, legalActions, sameAction } from '../engine/game';
import { SUIT_SYMBOL, type Suit } from '../engine/cards';
import type { Analysis } from '../ai/analysis';
import { type Explanation, pct, signed } from '../ai/explain';

export function ExplanationView({ ex, an, compact }: { ex: Explanation; an?: Analysis; compact?: boolean }) {
  const [showStats, setShowStats] = useState(!compact);
  return (
    <SharedExplanationView ex={ex} compact={compact}>
      {an && (
        <div className="stats">
          <button className="link" onClick={() => setShowStats(!showStats)}>
            {showStats ? 'Hide' : 'Show'} simulation numbers ({an.samples} deals of the hidden cards)
          </button>
          {showStats && <StatsTable an={an} />}
        </div>
      )}
    </SharedExplanationView>
  );
}

export function StatsTable({ an, chosen }: { an: Analysis; chosen?: Action }) {
  const bidding = an.phase === 'bid1' || an.phase === 'bid2';
  return (
    <table className="stats-table">
      <thead>
        <tr>
          <th>Option</th>
          <th title="Average points for your side minus the opponents', per hand">Avg pts</th>
          <th title="Average tricks your side takes">Your tricks</th>
          <th title="Chance the makers take 3+ tricks">Makers make</th>
          <th title="Chance the makers are euchred">Euchred</th>
          {bidding && <th title="Chance nobody names trump">Passed out</th>}
        </tr>
      </thead>
      <tbody>
        {an.options.map((o, i) => (
          <tr key={i} className={`${i === 0 ? 'best' : ''} ${chosen && sameAction(chosen, o.action) ? 'chosen' : ''}`}>
            <td>{o.label}</td>
            <td>{signed(o.ev)}</td>
            <td>{o.myTricks.toFixed(1)}</td>
            <td>{pct(o.pMake)}</td>
            <td>{pct(o.pEuchre)}</td>
            {bidding && <td>{pct(o.pPassOut ?? 0)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Bidding buttons for the human. */
export function BidPanel({
  state,
  onAction,
  hint,
  disabled,
}: {
  state: HandState;
  onAction: (a: Action) => void;
  hint?: Action | null;
  disabled?: boolean;
}) {
  const acts = legalActions(state);
  if (state.phase === 'discard')
    return <div className="bid-panel prompt">You picked up the up card. Click a card in your hand to bury it.</div>;
  if (state.phase !== 'bid1' && state.phase !== 'bid2') return null;
  const btn = (a: Action, label?: string) => (
    <button
      key={JSON.stringify(a)}
      className={`bid-btn ${hint && sameAction(hint, a) ? 'hl-hint' : ''} ${a.type !== 'pass' && 'alone' in a && a.alone ? 'alone' : ''}`}
      onClick={() => onAction(a)}
      disabled={disabled}
    >
      {label ?? describeAction(a, state)}
    </button>
  );
  if (state.phase === 'bid1')
    return (
      <div className="bid-panel">
        {acts.map((a) => btn(a))}
      </div>
    );
  const suits = [...new Set(acts.filter((a) => a.type === 'call').map((a) => (a as { suit: Suit }).suit))];
  return (
    <div className="bid-panel">
      {acts.filter((a) => a.type === 'pass').map((a) => btn(a))}
      {suits.map((suit) => (
        <span key={suit} className="suit-group">
          {acts
            .filter((a) => a.type === 'call' && a.suit === suit)
            .map((a) =>
              btn(
                a,
                `${SUIT_SYMBOL[suit]} ${(a as { alone: boolean }).alone ? 'alone' : ''}`.trim(),
              ),
            )}
        </span>
      ))}
      {!acts.some((a) => a.type === 'pass') && <span className="prompt">Stick the dealer: you must name trump.</span>}
    </div>
  );
}
