// Runs Monte Carlo analysis off the main thread.
import type { HandState } from '../engine/game';
import { analyze } from './analysis';

self.onmessage = (e: MessageEvent<{ id: number; state: HandState; samples?: number }>) => {
  const { id, state, samples } = e.data;
  try {
    const analysis = analyze(state, { samples });
    self.postMessage({ id, analysis });
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
