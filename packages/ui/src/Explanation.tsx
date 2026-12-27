import type { ReactNode } from 'react';
import type { Grade } from './grades';

/** Coaching for one decision: what's best and why, plus an optional verdict on the player's choice. */
export interface CoachExplanation {
  headline: string;
  /** Facts about the position (seat, score, what's been played). */
  situation: string[];
  /** Why the recommended choice is right. */
  reasons: string[];
  verdict?: { grade: Grade; label: string; loss: number; text: string };
}

export function ExplanationView({ ex, compact, children }: { ex: CoachExplanation; compact?: boolean; children?: ReactNode }) {
  return (
    <div className="explanation">
      {ex.verdict && (
        <div className={`grade grade-${ex.verdict.grade}`}>
          <strong>{ex.verdict.label}</strong>: {ex.verdict.text}
        </div>
      )}
      <div className="headline">{ex.headline}</div>
      {ex.reasons.length > 0 && (
        <ul className="reasons">
          {ex.reasons.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      )}
      {ex.situation.length > 0 && (
        <details className="situation" open={!compact}>
          <summary>Situation</summary>
          <ul>
            {ex.situation.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </details>
      )}
      {children}
    </div>
  );
}

/** Banner shown when the game pauses on a costly decision. */
export function MistakeBanner({ onTakeBack, onContinue }: { onTakeBack: () => void; onContinue: () => void }) {
  return (
    <div className="paused-banner">
      <p>That choice looks costly. Read why below, then:</p>
      <button className="primary" onClick={onTakeBack}>
        Take it back
      </button>
      <button onClick={onContinue}>Continue anyway</button>
    </div>
  );
}
