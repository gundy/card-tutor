import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type Action,
  type HandResult,
  type HandState,
  type NumPlayers,
  type Trick,
  applyAction,
  completedTricks,
  dealHand,
  handResult,
  scoreSlots,
} from '../engine/game';
import type { Analysis } from '../ai/analysis';
import { coachSamples, gradeChoice } from '../ai/analysis';
import { type AiLevel, analyzeAsync, botAction } from '../ai/client';
import { type Explanation, explain } from '../ai/explain';

export interface Settings {
  numPlayers: NumPlayers;
  stickDealer: boolean;
  allowLoner: boolean;
  target: number;
  aiLevel: AiLevel;
  openHands: boolean;
  liveFeedback: boolean;
  pauseOnMistakes: boolean;
  speed: 'slow' | 'normal' | 'fast';
  showTracker: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  numPlayers: 4,
  stickDealer: false,
  allowLoner: true,
  target: 10,
  aiLevel: 'solid',
  openHands: false,
  liveFeedback: true,
  pauseOnMistakes: true,
  speed: 'normal',
  showTracker: true,
};

const SPEED = { slow: [1100, 1900], normal: [650, 1300], fast: [250, 700] } as const;

export interface Decision {
  player: number;
  state: HandState;
  action: Action;
}

export interface HandRecord {
  id: number;
  decisions: Decision[];
  final: HandState;
  result: HandResult | null;
}

export interface Coaching {
  ex: Explanation;
  an: Analysis;
  /** The state the coaching refers to. */
  state: HandState;
}

const SETTINGS_KEY = 'euchre-tutor-settings';

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return DEFAULT_SETTINGS;
}

export const rulesOf = (st: Settings) => ({
  numPlayers: st.numPlayers,
  stickDealer: st.stickDealer,
  allowLoner: st.allowLoner,
  target: st.target,
});

const randomDealer = (n: number) => Math.floor(Math.random() * n);

export function useGame() {
  const [settings, setSettingsState] = useState<Settings>(loadSettings);
  const [hand, setHand] = useState<HandState>(() => dealHand(rulesOf(settings), randomDealer(settings.numPlayers)));
  const [scores, setScores] = useState<number[]>(() => new Array(scoreSlots(rulesOf(settings))).fill(0));
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [history, setHistory] = useState<HandRecord[]>([]);
  const [shownTrick, setShownTrick] = useState<Trick | null>(null);
  const [hint, setHint] = useState<Coaching | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [feedback, setFeedback] = useState<(Coaching & { decisionIndex: number }) | null>(null);
  const [awaitingFeedback, setAwaitingFeedback] = useState(false);
  const [paused, setPaused] = useState(false);
  const [tally, setTally] = useState({ decisions: 0, best: 0, mistakes: 0, lost: 0 });
  const [gameOver, setGameOver] = useState<number | null>(null);
  /** Pause the bots (e.g. while reviewing or exploring). */
  const [suspended, setSuspended] = useState(false);
  const handRef = useRef(hand);
  handRef.current = hand;
  const handId = useRef(1);

  const setSettings = useCallback((patch: Partial<Settings>) => {
    setSettingsState((old) => {
      const next = { ...old, ...patch };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const newGame = useCallback((st: Settings = settings) => {
    const rules = rulesOf(st);
    handId.current++;
    setHand(dealHand(rules, randomDealer(st.numPlayers)));
    setScores(new Array(scoreSlots(rules)).fill(0));
    setDecisions([]);
    setHistory([]);
    setShownTrick(null);
    setHint(null);
    setFeedback(null);
    setPaused(false);
    setAwaitingFeedback(false);
    setGameOver(null);
  }, [settings]);

  const apply = useCallback((before: HandState, a: Action) => {
    const next = applyAction(before, a);
    setDecisions((d) => [...d, { player: before.turn, state: before, action: a }]);
    if (completedTricks(next).length > completedTricks(before).length) {
      setShownTrick(next.tricks.filter((t) => t.winner !== null).at(-1)!);
    }
    setHand(next);
    return next;
  }, []);

  // Clear the finished trick from the table after a pause.
  useEffect(() => {
    if (!shownTrick) return;
    const t = setTimeout(() => setShownTrick(null), SPEED[settings.speed][1]);
    return () => clearTimeout(t);
  }, [shownTrick, settings.speed]);

  // Bots take their turns.
  useEffect(() => {
    const actionable = ['bid1', 'bid2', 'discard', 'play'].includes(hand.phase);
    if (!actionable || hand.turn === 0 || shownTrick || paused || awaitingFeedback || gameOver !== null || suspended) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const a = await botAction(hand, settings.aiLevel);
      if (!cancelled && handRef.current === hand) apply(hand, a);
    }, SPEED[settings.speed][0]);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [hand, shownTrick, paused, awaitingFeedback, settings.aiLevel, settings.speed, apply, gameOver, suspended]);

  const humanAct = useCallback(
    (a: Action) => {
      const before = handRef.current;
      if (before.turn !== 0) return;
      setHint(null);
      setShownTrick(null);
      apply(before, a);
      if (!settings.liveFeedback) return;
      setAwaitingFeedback(true);
      const decisionIndex = decisions.length;
      const myHand = handId.current;
      // Grade with the same analysis the hint showed, if you asked for one here.
      const fromHint = hint && hint.state === before ? Promise.resolve(hint.an) : null;
      (fromHint ?? analyzeAsync(before, coachSamples(before)))
        .then((an) => {
          if (myHand !== handId.current) return;
          const ex = explain(before, an, a);
          const g = gradeChoice(an, a);
          setFeedback({ ex, an, state: before, decisionIndex });
          setTally((t) => ({
            decisions: t.decisions + 1,
            best: t.best + (g.grade === 'best' || g.grade === 'good' ? 1 : 0),
            mistakes: t.mistakes + (g.grade === 'mistake' || g.grade === 'blunder' ? 1 : 0),
            lost: t.lost + g.loss,
          }));
          if (settings.pauseOnMistakes && (g.grade === 'mistake' || g.grade === 'blunder')) setPaused(true);
        })
        .finally(() => {
          if (myHand === handId.current) setAwaitingFeedback(false);
        });
    },
    [apply, decisions.length, settings.liveFeedback, settings.pauseOnMistakes, hint],
  );

  /** Undo the human's last decision (and anything after it). */
  const takeBack = useCallback(() => {
    if (!feedback) return;
    setHand(feedback.state);
    setDecisions((d) => d.slice(0, feedback.decisionIndex));
    setShownTrick(null);
    setPaused(false);
    setFeedback(null);
  }, [feedback]);

  const resume = useCallback(() => setPaused(false), []);

  const requestHint = useCallback(() => {
    const st = handRef.current;
    if (st.turn !== 0) return;
    setHintLoading(true);
    analyzeAsync(st, coachSamples(st))
      .then((an) => {
        if (handRef.current === st) setHint({ ex: explain(st, an), an, state: st });
      })
      .finally(() => setHintLoading(false));
  }, []);

  const result = hand.phase === 'handOver' ? handResult(hand) : null;

  const nextHand = useCallback(() => {
    const cur = handRef.current;
    const res = cur.phase === 'handOver' ? handResult(cur) : null;
    const record: HandRecord = { id: handId.current, decisions, final: cur, result: res };
    setHistory((h) => [...h, record]);
    let newScores = scores;
    if (res) {
      newScores = scores.map((v, i) => v + res.points[i]);
      setScores(newScores);
      const winner = newScores.findIndex((v) => v >= cur.rules.target);
      if (winner >= 0) {
        setGameOver(winner);
        return;
      }
    }
    handId.current++;
    setHand(dealHand(cur.rules, (cur.dealer + 1) % cur.rules.numPlayers));
    setDecisions([]);
    setShownTrick(null);
    setHint(null);
    setFeedback(null);
    setPaused(false);
  }, [decisions, scores]);

  const currentRecord: HandRecord = { id: handId.current, decisions, final: hand, result };

  return {
    settings,
    setSettings,
    hand,
    scores,
    decisions,
    history,
    currentRecord,
    shownTrick,
    clearShownTrick: () => setShownTrick(null),
    hint,
    hintLoading,
    requestHint,
    feedback,
    clearFeedback: () => setFeedback(null),
    awaitingFeedback,
    paused,
    takeBack,
    resume,
    humanAct,
    result,
    nextHand,
    newGame,
    tally,
    gameOver,
    setSuspended,
  };
}

export type Game = ReturnType<typeof useGame>;
