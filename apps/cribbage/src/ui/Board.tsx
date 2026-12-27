// A cribbage board: one track per player/team, 120 holes in groups of five (two rows of 60),
// plus the game hole. Each side has a front peg (current score) and back peg (previous score).
import type { CribState } from '../engine/game';
import { slotCount } from '../engine/game';

export const SLOT_COLORS = ['#d32f2f', '#1565c0', '#2e7d32'];

export function slotNames(s: CribState): string[] {
  const n = s.rules.numPlayers;
  if (n === 4) return ['You & Partner', 'West & East'];
  if (n === 3) return ['You', 'West', 'East'];
  return ['You', 'Opponent'];
}

const HOLE = 7; // spacing
const GROUP_GAP = 5;

function holeX(i: number) {
  // i: 0..59 within a row
  return 14 + i * HOLE + Math.floor(i / 5) * GROUP_GAP;
}

export function Board({ s }: { s: CribState }) {
  const slots = slotCount(s.rules);
  const names = slotNames(s);
  const rowH = 12;
  const trackH = slots * rowH + 6;
  const width = holeX(59) + 40;
  const height = trackH * 2 + 30;
  const pos = (score: number, slot: number) => {
    if (score <= 0) return { x: 6, y: 10 + slot * rowH };
    if (score >= 121) return { x: width - 16, y: trackH + 4 };
    const i = score - 1;
    const row = i < 60 ? 0 : 1;
    const col = row === 0 ? i : 119 - i; // second row runs back the other way
    return { x: holeX(col), y: 10 + row * (trackH + 10) + slot * rowH };
  };
  return (
    <div className="board">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Cribbage board">
        <rect x="0" y="0" width={width} height={height} rx="10" fill="#c69255" />
        {[0, 1].map((row) =>
          [...Array(slots).keys()].map((slot) =>
            [...Array(60).keys()].map((col) => {
              const y = 10 + row * (trackH + 10) + slot * rowH;
              return <circle key={`${row}-${slot}-${col}`} cx={holeX(col)} cy={y} r="1.9" fill="#5a3a17" />;
            }),
          ),
        )}
        {/* Markers: skunk line at 91 (second row) and the game hole */}
        <line x1={holeX(119 - 90) - 4} x2={holeX(119 - 90) - 4} y1={trackH + 12} y2={trackH * 2 + 14} stroke="#5a3a17" strokeDasharray="2 2" />
        <text x={holeX(119 - 90) - 2} y={height - 4} fontSize="8" fill="#3b2410">
          skunk line (91)
        </text>
        <circle cx={width - 16} cy={trackH + 4} r="4" fill="#5a3a17" />
        <text x={width - 30} y={trackH + 20} fontSize="8" fill="#3b2410">
          121
        </text>
        {[...Array(slots).keys()].map((slot) => {
          const back = pos(s.backPegs[slot], slot);
          const front = pos(s.scores[slot], slot);
          return (
            <g key={slot}>
              <circle cx={back.x} cy={back.y} r="3.2" fill={SLOT_COLORS[slot]} opacity="0.55" />
              <circle cx={front.x} cy={front.y} r="3.6" fill={SLOT_COLORS[slot]} stroke="#fff" strokeWidth="0.8" />
            </g>
          );
        })}
      </svg>
      <div className="board-legend">
        {names.map((nm, i) => (
          <span key={i}>
            <i style={{ background: SLOT_COLORS[i] }} /> {nm}: <strong>{s.scores[i]}</strong>
          </span>
        ))}
      </div>
    </div>
  );
}
