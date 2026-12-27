import { useState } from 'react';
import { Modal } from '@tutor/ui';
import type { NumPlayers } from '../engine/game';
import { type AiLevel, AI_INFO, AI_LEVEL_LABEL } from '../ai/bots';
import type { CribGame, Settings } from './useCribGame';

const FORMAT_INFO: Record<NumPlayers, string> = {
  2: 'The classic game: 6 cards each, throw 2 to the crib.',
  3: '5 cards each, plus one dealt straight to the crib; everyone throws 1.',
  4: 'Partners sit across. 5 cards each, throw 1; partners share a score and the dealer\'s side owns the crib.',
};

export function SettingsPanel({ g, onClose }: { g: CribGame; onClose: () => void }) {
  const [d, setD] = useState<Settings>(g.settings);
  const set = (p: Partial<Settings>) => setD((x) => ({ ...x, ...p }));
  const restartNeeded = d.numPlayers !== g.settings.numPlayers || d.muggins !== g.settings.muggins;
  const save = (restart: boolean) => {
    g.setSettings(d);
    if (restart) g.newMatch(d);
    onClose();
  };
  return (
    <Modal className="settings">
      <h2>Settings</h2>
      <fieldset>
        <legend>Players</legend>
        {([2, 3, 4] as NumPlayers[]).map((n) => (
          <label key={n} className="radio">
            <input type="radio" checked={d.numPlayers === n} onChange={() => set({ numPlayers: n })} />
            <span>
              <strong>{n === 4 ? '4 players: partners' : `${n} players`}</strong>
              <small>{FORMAT_INFO[n]}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Opponents</legend>
        {(['beginner', 'solid', 'expert'] as AiLevel[]).map((l) => (
          <label key={l} className="radio">
            <input type="radio" checked={d.aiLevel === l} onChange={() => set({ aiLevel: l })} />
            <span>
              <strong>{AI_LEVEL_LABEL[l]}</strong>
              <small>{AI_INFO[l]}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Learning aids</legend>
        <label className="check">
          <input type="checkbox" checked={d.countMyself} onChange={(e) => set({ countMyself: e.target.checked })} />
          Counting practice: I count my own hand and crib
        </label>
        <label className="check">
          <input type="checkbox" checked={d.muggins} onChange={(e) => set({ muggins: e.target.checked })} />
          Muggins: opponents take any points I miss when counting
        </label>
        <label className="check">
          <input type="checkbox" checked={d.openHands} onChange={(e) => set({ openHands: e.target.checked })} />
          Open hands (show everyone's cards)
        </label>
        <label className="check">
          <input type="checkbox" checked={d.liveFeedback} onChange={(e) => set({ liveFeedback: e.target.checked })} />
          Grade my discards and pegging as I play
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={d.pauseOnMistakes}
            disabled={!d.liveFeedback}
            onChange={(e) => set({ pauseOnMistakes: e.target.checked })}
          />
          Pause on mistakes so I can take the move back
        </label>
        <label>
          Speed{' '}
          <select value={d.speed} onChange={(e) => set({ speed: e.target.value as Settings['speed'] })}>
            <option value="slow">Slow</option>
            <option value="normal">Normal</option>
            <option value="fast">Fast</option>
          </select>
        </label>
      </fieldset>
      <div className="modal-actions">
        <button onClick={onClose}>Cancel</button>
        {restartNeeded ? (
          <button className="primary" onClick={() => save(true)}>
            Save and start a new game
          </button>
        ) : (
          <>
            <button onClick={() => save(true)}>Save and start a new game</button>
            <button className="primary" onClick={() => save(false)}>
              Save
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
