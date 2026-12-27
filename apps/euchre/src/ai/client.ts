// Promise-based access to the analysis worker (falls back to the main thread if workers are unavailable).
import type { Action, HandState } from '../engine/game';
import { type Analysis, analyze } from './analysis';
import { heuristicAction } from './heuristics';

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (a: Analysis) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; analysis?: Analysis; error?: string }>) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.analysis) p.resolve(e.data.analysis);
      else p.reject(new Error(e.data.error));
    };
  } catch {
    worker = null;
  }
  return worker;
}

export function analyzeAsync(state: HandState, samples?: number): Promise<Analysis> {
  const w = getWorker();
  if (!w) return Promise.resolve(analyze(state, { samples }));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    w.postMessage({ id, state, samples });
  });
}

export type AiLevel = 'beginner' | 'solid' | 'expert';

export const AI_LEVEL_LABEL: Record<AiLevel, string> = {
  beginner: 'Beginner',
  solid: 'Solid',
  expert: 'Expert',
};

/** Decide a bot's action at the given level. */
export async function botAction(state: HandState, level: AiLevel): Promise<Action> {
  if (level !== 'expert') return heuristicAction(state, level);
  const an = await analyzeAsync(state, state.phase === 'play' ? 60 : 30);
  return an.best.action;
}
