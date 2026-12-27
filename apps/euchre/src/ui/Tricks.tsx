import { useState } from 'react';
import { type HandState, type Trick, isMakerSide } from '../engine/game';
import { seatName } from '../ai/explain';
import { CardView } from './CardView';

/** Identity of a trick that survives state cloning. */
export const trickKey = (t: Trick) => `${t.leader}:${t.plays.map((p) => p.card).join('')}`;

/**
 * Face-down stack of the tricks a player has won. Click a card to turn the trick over.
 * `hide` excludes a trick still on display in the middle of the table.
 */
export function WonPile({ s, player, hide }: { s: HandState; player: number; hide?: Trick | null }) {
  const [open, setOpen] = useState<number | null>(null);
  const hideKey = hide ? trickKey(hide) : null;
  const won = s.tricks
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => t.winner === player && trickKey(t) !== hideKey);
  if (!s.trump) return null;
  return (
    <div className="won-pile" onClick={(e) => e.stopPropagation()}>
      {won.length === 0 && <span className="won-empty">no tricks</span>}
      {won.map(({ i }) => (
        <button
          key={i}
          className={`won-trick ${open === i ? 'open' : ''}`}
          title={`Trick ${i + 1}: click to turn over`}
          onClick={() => setOpen(open === i ? null : i)}
        >
          <span className="won-num">{i + 1}</span>
        </button>
      ))}
      {open !== null && s.tricks[open] && (
        <div className="won-popover">
          <div className="won-popover-head">
            Trick {open + 1}, won by {seatName(s, player)}
            <button className="link" onClick={() => setOpen(null)}>
              close
            </button>
          </div>
          <TrickCards s={s} t={s.tricks[open]} />
        </div>
      )}
    </div>
  );
}

function TrickCards({ s, t }: { s: HandState; t: Trick }) {
  return (
    <div className="trick-cards">
      {t.plays.map((pc, k) => (
        <div key={pc.player} className={`trick-play ${t.winner === pc.player ? 'won' : ''}`}>
          <CardView card={pc.card} small trump={s.trump} highlight={t.winner === pc.player ? 'best' : null} />
          <span className="trick-player">
            {seatName(s, pc.player)}
            {k === 0 ? ' (led)' : ''}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Running list of completed tricks with a tally, for the sidebar and the hand review. */
export function TrickHistory({ s, hide }: { s: HandState; hide?: Trick | null }) {
  if (!s.trump) return null;
  const hideKey = hide ? trickKey(hide) : null;
  const done = s.tricks.filter((t) => t.winner !== null && trickKey(t) !== hideKey);
  const n = s.rules.numPlayers;
  const side = (p: number) => (n === 4 ? (p % 2 === 0 ? 'us' : 'them') : isMakerSide(s, p) ? 'makers' : 'defenders');
  const count = (label: string) => done.filter((t) => side(t.winner!) === label).length;
  const labels = n === 4 ? ['us', 'them'] : ['makers', 'defenders'];
  const names: Record<string, string> = { us: 'Your team', them: 'West & East', makers: `Maker (${seatName(s, s.maker!)})`, defenders: 'Defenders' };
  return (
    <div className="panel trick-history">
      <h3>Tricks played</h3>
      <div className="tally-bar">
        {labels.map((l) => (
          <span key={l} className={`tally-side side-${l}`}>
            {names[l]}: <strong>{count(l)}</strong>
            <span className="tally-dots">
              {done.filter((t) => side(t.winner!) === l).map((_, i) => (
                <i key={i} />
              ))}
            </span>
          </span>
        ))}
      </div>
      {done.length === 0 ? (
        <p className="muted">No tricks finished yet.</p>
      ) : (
        <ol className="trick-list">
          {done.map((t, i) => (
            <li key={i} className={`side-${side(t.winner!)}`}>
              <div className="trick-list-head">
                Trick {i + 1}: <strong>{seatName(s, t.winner!)}</strong> won
              </div>
              <TrickCards s={s} t={t} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
