// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import App from '../src/App';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('app smoke test', () => {
  it('renders, plays through bidding with hints and opens other tabs', async () => {
    localStorage.setItem('euchre-tutor-settings', JSON.stringify({ speed: 'fast', aiLevel: 'expert', openHands: true }));
    render(<App />);
    expect(screen.getByText('Euchre Tutor')).toBeTruthy();
    // Let bots act until it's our turn or a few seconds pass; click whatever is available.
    for (let i = 0; i < 120; i++) {
      await act(async () => { await sleep(100); });
      const hintBtn = screen.queryByText('What should I do?');
      if (hintBtn && i % 7 === 0) { fireEvent.click(hintBtn); await act(async () => { await sleep(50); }); }
      const pass = screen.queryAllByRole('button').find((b) => b.textContent === 'Pass');
      if (pass) { fireEvent.click(pass); continue; }
      const cont = screen.queryByText('Continue anyway');
      if (cont) { fireEvent.click(cont); continue; }
      const next = screen.queryByText('Next hand') ?? screen.queryByText('Redeal');
      if (next) { fireEvent.click(next); continue; }
      const playable = document.querySelectorAll('.hand.human .card.clickable');
      if (playable.length) { fireEvent.click(playable[0]); continue; }
      const suitBtn = document.querySelector('.suit-group .bid-btn') as HTMLElement | null;
      if (suitBtn) fireEvent.click(suitBtn);
    }
    console.log('STATUS', document.querySelector('.status')?.textContent, '| HISTORY', document.querySelector('.history')?.textContent, '| TALLY', document.querySelector('.tally')?.textContent, '| SCORES', [...document.querySelectorAll('.score strong')].map(e=>e.textContent).join('-'));
    const reviewLink = screen.queryAllByText('review')[0];
    if (reviewLink) {
      fireEvent.click(reviewLink);
      expect(screen.getByText('Hand review')).toBeTruthy();
      for (let k = 0; k < 6; k++) fireEvent.click(screen.getByText('Next ▶'));
      await act(async () => { await sleep(1500); });
      console.log('REVIEW', document.querySelector('.review-right')?.textContent?.slice(0, 400));
      fireEvent.click(screen.getByText('Close'));
    }
    fireEvent.click(screen.getByText('Learn'));
    expect(screen.getByText(/Card ranks and the bowers/, { selector: 'h2' })).toBeTruthy();
    fireEvent.click(screen.getByText('Drills'));
    await act(async () => { await sleep(1500); });
    expect(document.querySelector('.drills-view')).toBeTruthy();
  }, 60000);
});
