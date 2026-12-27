// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import App from '../src/App';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('cribbage app smoke test', () => {
  it('plays hands through the UI, then opens drills and learn', async () => {
    localStorage.setItem('cribbage-tutor-settings', JSON.stringify({ speed: 'fast', aiLevel: 'expert', pauseOnMistakes: false, countMyself: true }));
    render(<App />);
    let hands = 0, counted = 0, pegged = 0, discarded = 0;
    for (let i = 0; i < 400 && hands < 2; i++) {
      await act(async () => { await sleep(60); });
      const next = screen.queryByText('Next hand');
      if (next) { fireEvent.click(next); hands++; continue; }
      const input = document.querySelector('.count-input input') as HTMLInputElement | null;
      if (input) { fireEvent.change(input, { target: { value: '4' } }); fireEvent.click(screen.getByText('Check')); counted++; continue; }
      const peg = screen.queryByText('Peg it and continue');
      if (peg) { fireEvent.click(peg); continue; }
      const send = screen.queryAllByRole('button').find((b) => b.textContent?.startsWith('Send'));
      if (send) {
        const cards = document.querySelectorAll('.hand.human .card.clickable');
        if ((send as HTMLButtonElement).disabled) { fireEvent.click(cards[0]); fireEvent.click(cards[1]); continue; }
        fireEvent.click(send); discarded++; continue;
      }
      const playableCards = document.querySelectorAll('.hand.human .card.clickable');
      if (playableCards.length && document.querySelector('.status')?.textContent?.startsWith('Your play')) {
        if (i % 5 === 0) fireEvent.click(screen.getByText('What should I do?'));
        fireEvent.click(playableCards[0]); pegged++; continue;
      }
      if (screen.queryByText('New game')) break;
    }
    console.log('SMOKE', { hands, counted, pegged, discarded, scores: document.querySelector('.board-legend')?.textContent, tally: document.querySelector('.tally')?.textContent });
    expect(discarded).toBeGreaterThan(0);
    expect(pegged).toBeGreaterThan(0);
    expect(counted).toBeGreaterThan(0);
    const recap = screen.queryAllByText('recap')[0];
    if (recap) { fireEvent.click(recap); expect(screen.getByText(/recap$/, { selector: 'h2' })).toBeTruthy(); fireEvent.click(screen.getByText('Close')); }
    fireEvent.click(screen.getByText('Drills'));
    await act(async () => { await sleep(1500); });
    expect(document.querySelector('.drills-view')).toBeTruthy();
    fireEvent.click(screen.getByText('Learn'));
    expect(screen.getByText(/How points are scored/, { selector: 'h2' })).toBeTruthy();
  }, 120000);
});
