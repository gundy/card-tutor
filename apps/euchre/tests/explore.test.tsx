// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { makeRng } from '../src/engine/cards';
import { DEFAULT_RULES, applyAction, dealHand, handResult, legalCards, type Action, type HandState } from '../src/engine/game';
import { heuristicAction } from '../src/ai/heuristics';
import { ExploreView, euchreAdapter } from '../src/ui/ExploreView';
import type { HandRecord } from '../src/ui/useGame';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function recordedHand(seed: number): { record: HandRecord; start: number } | null {
  const rng = makeRng(seed);
  let s: HandState = dealHand({ ...DEFAULT_RULES, stickDealer: true }, 3, rng);
  const decisions: HandRecord['decisions'] = [];
  while (s.phase !== 'handOver') {
    const a: Action = heuristicAction(s, 'solid', rng);
    decisions.push({ player: s.turn, state: s, action: a });
    s = applyAction(s, a);
  }
  const start = decisions.findIndex((d) => d.player === 0 && d.state.phase === 'play' && legalCards(d.state, 0).length >= 2);
  if (start < 0) return null;
  return { record: { id: 1, decisions, final: s, result: handResult(s) }, start };
}

describe('euchre what-if explorer', () => {
  it('replays as played, dedupes the same move, and branches on a different one', async () => {
    let rec = null;
    for (let seed = 1; !rec; seed++) rec = recordedHand(seed);
    const { record, start } = rec;
    render(<ExploreView record={record} start={start} level="solid" onClose={() => {}} />);
    const rows = () => document.querySelectorAll('.branch-list tbody tr');
    expect(rows().length).toBe(1);
    expect(rows()[0].textContent).toContain('As played');
    expect(rows()[0].textContent).toContain(euchreAdapter('solid').outcome(record.final));

    const played = (record.decisions[start].action as { card: string }).card;
    const cardEl = (code: string) =>
      [...document.querySelectorAll('.hand.human .card.clickable')].find((el) => el.getAttribute('aria-label') === labelOf(code)) as HTMLElement;
    // Same move as played: no new branch.
    fireEvent.click(cardEl(played));
    await act(async () => { await sleep(50); });
    expect(rows().length).toBe(1);
    // Go back to the start and try a different card.
    fireEvent.click(screen.getByText('Start (your decision)'));
    const other = legalCards(record.decisions[start].state, 0).find((c) => c !== played)!;
    fireEvent.click(cardEl(other));
    for (let i = 0; i < 40 && rows().length < 2; i++) await act(async () => { await sleep(50); });
    expect(rows().length).toBe(2);
    // Keep playing your own moves in the new line until the hand ends.
    for (let i = 0; i < 40; i++) {
      await act(async () => { await sleep(30); });
      const clickable = document.querySelectorAll('.hand.human .card.clickable');
      if (!clickable.length) break;
      fireEvent.click(clickable[0]);
    }
    const outcomes = [...rows()].map((r) => r.textContent ?? '');
    expect(outcomes.some((t) => t.includes('Unfinished'))).toBe(false);
  }, 30000);
});

function labelOf(code: string) {
  const rank = code[0] === 'T' ? '10' : code[0];
  const suit = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' }[code[1] as 'S'];
  return `${rank} of ${suit}`;
}
