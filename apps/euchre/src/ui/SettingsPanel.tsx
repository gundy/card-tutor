import { useState } from 'react';
import type { NumPlayers } from '../engine/game';
import { type AiLevel, AI_LEVEL_LABEL } from '../ai/client';
import type { Game, Settings } from './useGame';

const FORMAT_INFO: Record<NumPlayers, string> = {
  4: 'Classic euchre: you and your partner (North) against West and East.',
  3: 'Cutthroat: every player for themselves. Whoever names trump plays against the other two, who team up for that hand. If the maker is euchred, both defenders score 2.',
  2: 'Heads-up: 5 cards each; the rest of the deck sits out unseen, so luck plays a bigger part and lighter bids win.',
};

const AI_INFO: Record<AiLevel, string> = {
  beginner: 'Follows the basic rules of thumb but makes careless bids and plays.',
  solid: 'Plays sound rules of thumb consistently, like a decent club player.',
  expert: 'Deals out the cards it can\'t see many times and plays what scores best on average.',
};

export function SettingsPanel({ game, onClose }: { game: Game; onClose: () => void }) {
  const [draft, setDraft] = useState<Settings>(game.settings);
  const set = (p: Partial<Settings>) => setDraft((d) => ({ ...d, ...p }));
  const needsNewGame =
    draft.numPlayers !== game.settings.numPlayers ||
    draft.stickDealer !== game.settings.stickDealer ||
    draft.allowLoner !== game.settings.allowLoner ||
    draft.target !== game.settings.target;

  const save = (restart: boolean) => {
    game.setSettings(draft);
    if (restart) game.newGame(draft);
    onClose();
  };

  return (
    <div className="modal-backdrop">
      <div className="modal settings">
        <h2>Settings</h2>
        <fieldset>
          <legend>Format</legend>
          {([4, 3, 2] as NumPlayers[]).map((n) => (
            <label key={n} className="radio">
              <input type="radio" checked={draft.numPlayers === n} onChange={() => set({ numPlayers: n })} />
              <span>
                <strong>{n === 4 ? '4 players: partners' : n === 3 ? '3 players: cutthroat' : '2 players'}</strong>
                <small>{FORMAT_INFO[n]}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Rules</legend>
          <label className="check">
            <input type="checkbox" checked={draft.stickDealer} onChange={(e) => set({ stickDealer: e.target.checked })} />
            Stick the dealer (if everyone passes twice, the dealer must name trump)
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={draft.allowLoner}
              disabled={draft.numPlayers !== 4}
              onChange={(e) => set({ allowLoner: e.target.checked })}
            />
            Allow going alone (4-player)
          </label>
          <label>
            Play to{' '}
            <select value={draft.target} onChange={(e) => set({ target: Number(e.target.value) })}>
              {[5, 7, 10, 15].map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>{' '}
            points
          </label>
        </fieldset>
        <fieldset>
          <legend>Opponents</legend>
          {(['beginner', 'solid', 'expert'] as AiLevel[]).map((l) => (
            <label key={l} className="radio">
              <input type="radio" checked={draft.aiLevel === l} onChange={() => set({ aiLevel: l })} />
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
            <input type="checkbox" checked={draft.openHands} onChange={(e) => set({ openHands: e.target.checked })} />
            Open hands (show every player's cards)
          </label>
          <label className="check">
            <input type="checkbox" checked={draft.liveFeedback} onChange={(e) => set({ liveFeedback: e.target.checked })} />
            Grade each of my decisions as I play
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={draft.pauseOnMistakes}
              disabled={!draft.liveFeedback}
              onChange={(e) => set({ pauseOnMistakes: e.target.checked })}
            />
            Pause on mistakes so I can take the move back
          </label>
          <label className="check">
            <input type="checkbox" checked={draft.showTracker} onChange={(e) => set({ showTracker: e.target.checked })} />
            Show the card tracker
          </label>
          <label>
            Speed{' '}
            <select value={draft.speed} onChange={(e) => set({ speed: e.target.value as Settings['speed'] })}>
              <option value="slow">Slow</option>
              <option value="normal">Normal</option>
              <option value="fast">Fast</option>
            </select>
          </label>
        </fieldset>
        <div className="modal-actions">
          <button onClick={onClose}>Cancel</button>
          {needsNewGame ? (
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
      </div>
    </div>
  );
}
