// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { makeRng } from '@tutor/cards';
import { DEFAULT_RULES, actor, applyAction, newGame, playable, type CribState } from '../src/engine/game';
import { botAction } from '../src/ai/bots';
import { ExploreView, cribAdapter } from '../src/ui/ExploreView';
import type { Decision, HandLog } from '../src/ui/useCribGame';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function recordedHand(seed: number): { log: HandLog; start: number } | null {
  const rng = makeRng(seed);
  let s: CribState = newGame({ ...DEFAULT_RULES }, 1, rng);
  const decisions: Decision[] = [];
  while (s.phase !== 'handOver' && s.phase !== 'gameOver') {
    const a = s.phase === 'show' ? ({ type: 'count' } as const) : botAction(s, 'solid', rng, actor(s));
    decisions.push({ player: a.type === 'discard' ? a.player : actor(s), state: s, action: a });
    s = applyAction(s, a);
  }
  const start = decisions.findIndex((d) => d.player === 0 && d.state.phase === 'play' && playable(d.state, 0).length >= 2);
  return start < 0 ? null : { log: { hand: 1, final: s, decisions }, start };
}

describe('cribbage what-if explorer', () => {
  it('replays as played and branches on a different card', async () => {
    let rec = null;
    for (let seed = 1; !rec; seed++) rec = recordedHand(seed);
    const { log, start } = rec;
    render(<ExploreView log={log} start={start} level="solid" onClose={() => {}} />);
    const rows = () => document.querySelectorAll('.branch-list tbody tr');
    expect(rows()[0].textContent).toContain('As played');
    expect(rows()[0].textContent).toContain(cribAdapter('solid').outcome(log.final));
    const played = (log.decisions[start].action as { card: string }).card;
    const other = playable(log.decisions[start].state, 0).find((c) => c !== played)!;
    fireEvent.click(screen.getByText('Start (your decision)'));
    const el = [...document.querySelectorAll('.hand.human .card.clickable')].find((e) => e.getAttribute('aria-label')?.startsWith(other[0] === 'T' ? '10' : other[0]) && e.getAttribute('aria-label')?.includes({ S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' }[other[1] as 'S'])) as HTMLElement;
    fireEvent.click(el);
    for (let i = 0; i < 40; i++) {
      await act(async () => { await sleep(30); });
      const clickable = document.querySelectorAll('.hand.human .card.clickable');
      if (clickable.length) fireEvent.click(clickable[0]);
      else if (rows().length === 2 && document.querySelector('.recap')) break;
    }
    expect(rows().length).toBe(2);
    expect([...rows()].some((r) => r.textContent?.includes('Unfinished'))).toBe(false);
  }, 30000);
});
