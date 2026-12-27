import type { ReactNode } from 'react';

// Shared vocabulary for grading a player's decision against the best option.

export type Grade = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export const GRADE_LABEL: Record<Grade, string> = {
  best: 'Best play',
  good: 'Good',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
};

/** Grade a loss (in points versus the best option) using game-specific thresholds. */
export function gradeLoss(loss: number, t: [number, number, number, number]): Grade {
  return loss < t[0] ? 'best' : loss < t[1] ? 'good' : loss < t[2] ? 'inaccuracy' : loss < t[3] ? 'mistake' : 'blunder';
}

export const isGoodGrade = (g: Grade) => g === 'best' || g === 'good';
export const isBadGrade = (g: Grade) => g === 'mistake' || g === 'blunder';

export function GradeTag({ grade, children }: { grade: Grade; children?: ReactNode }) {
  return (
    <span className={`grade-tag grade-${grade}`}>
      {GRADE_LABEL[grade]}
      {children}
    </span>
  );
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const signed = (x: number, digits = 2) => `${x >= 0 ? '+' : ''}${x.toFixed(digits)}`;
