import { useCallback, useEffect, useRef, useState } from 'react';
import { isBadGrade, isGoodGrade } from '@tutor/ui';
import type { Card } from '../engine/cards';
import { type Action, type CribState, type NumPlayers, actor, applyAction, deal, discardCount, newGame, showScore } from '../engine/game';
import { type AiLevel, botAction } from '../ai/bots';
import { type DiscardAnalysis, analyzeDiscard } from '../ai/discard';
import { type PegAnalysis, analyzePeg } from '../ai/pegging';
import { type Explanation, explainDiscard, explainPeg } from '../ai/explain';

export interface Settings {
  numPlayers: NumPlayers;
  muggins: boolean;
  aiLevel: AiLevel;
  openHands: boolean;
  liveFeedback: boolean;
  pauseOnMistakes: boolean;
  /** Counting practice: you count your own hand and crib. */
  countMyself: boolean;
  speed: 'slow' | 'normal' | 'fast';
}

export const DEFAULT_SETTINGS: Settings = {
  numPlayers: 2,
  muggins: false,
  aiLevel: 'solid',
  openHands: false,
  liveFeedback: true,
  pauseOnMistakes: true,
  countMyself: true,
  speed: 'normal',
};

const SPEED = { slow: [1100, 3200], normal: [700, 2200], fast: [300, 1200] } as const;
const KEY = 'cribbage-tutor-settings';

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return DEFAULT_SETTINGS;
}

export interface Coaching {
  ex: Explanation;
  an: DiscardAnalysis | PegAnalysis;
  state: CribState;
}

/** One move in the real game: the position before it, and what was done. */
export interface Decision {
  player: number;
  state: CribState;
  action: Action;
}

export interface HandLog {
  hand: number;
  final: CribState;
  decisions: Decision[];
}

const rulesOf = (st: Settings) => ({ numPlayers: st.numPlayers, target: 121, muggins: st.muggins });
const randomDealer = (n: number) => Math.floor(Math.random() * n);

export function useCribGame() {
  const [settings, setSettingsState] = useState<Settings>(loadSettings);
  const [game, setGame] = useState<CribState>(() => newGame(rulesOf(settings), randomDealer(settings.numPlayers)));
  const [selected, setSelected] = useState<Card[]>([]);
  const [hint, setHint] = useState<Coaching | null>(null);
  const [feedback, setFeedback] = useState<(Coaching & { before: CribState; chosen: Card[] | Card }) | null>(null);
  const [paused, setPaused] = useState(false);
  const [tally, setTally] = useState({ decisions: 0, good: 0, mistakes: 0, lost: 0 });
  const [history, setHistory] = useState<HandLog[]>([]);
  /** Counting practice: what you claimed for the current show item, once submitted. */
  const [claim, setClaim] = useState<number | null>(null);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  /** Pause the bots (e.g. while exploring). */
  const [suspended, setSuspended] = useState(false);
  const gameRef = useRef(game);
  gameRef.current = game;

  /** Apply actions in order, recording each as a decision. */
  const step = (before: CribState, actions: Action[]): CribState => {
    let s = before;
    const recs: Decision[] = [];
    for (const a of actions) {
      recs.push({ player: a.type === 'discard' ? a.player : actor(s), state: s, action: a });
      s = applyAction(s, a);
    }
    setDecisions((d) => [...d, ...recs]);
    return s;
  };

  const setSettings = useCallback((patch: Partial<Settings>) => {
    setSettingsState((old) => {
      const next = { ...old, ...patch };
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const newMatch = useCallback(
    (st: Settings = settings) => {
      setGame(newGame(rulesOf(st), randomDealer(st.numPlayers)));
      setSelected([]);
      setHint(null);
      setFeedback(null);
      setPaused(false);
      setHistory([]);
      setClaim(null);
      setDecisions([]);
    },
    [settings],
  );

  const showItem = game.phase === 'show' ? game.showOrder[game.showStep] : null;
  const humanCounts = !!showItem && showItem.owner === 0 && settings.countMyself;

  // Bots: discard together; peg in turn; the show advances on a timer (or waits for your count).
  useEffect(() => {
    if (paused || suspended) return;
    const g = game;
    let delay: number = SPEED[settings.speed][0];
    let act: (() => CribState) | null = null;
    if (g.phase === 'discard' && g.discards.some((d, p) => p !== 0 && d === null)) {
      act = () => {
        let s = g;
        for (let p = 1; p < s.rules.numPlayers; p++) {
          if (!s.discards[p]) s = step(s, [botAction(s, settings.aiLevel, Math.random, p)]);
        }
        return s;
      };
    } else if (g.phase === 'play' && g.turn !== 0) {
      act = () => step(g, [botAction(g, settings.aiLevel)]);
    } else if (g.phase === 'show' && !humanCounts) {
      delay = SPEED[settings.speed][1];
      act = () => step(g, [{ type: 'count' }]);
    }
    if (!act) return;
    const t = setTimeout(() => {
      if (gameRef.current === g) setGame(act!());
    }, delay);
    return () => clearTimeout(t);
  }, [game, paused, suspended, settings.aiLevel, settings.speed, humanCounts]);

  const grade = useCallback(
    (before: CribState, ex: Explanation, an: DiscardAnalysis | PegAnalysis, chosen: Card[] | Card) => {
      setFeedback({ ex, an, state: before, before, chosen });
      const g = ex.verdict!;
      setTally((t) => ({
        decisions: t.decisions + 1,
        good: t.good + (isGoodGrade(g.grade) ? 1 : 0),
        mistakes: t.mistakes + (isBadGrade(g.grade) ? 1 : 0),
        lost: t.lost + g.loss,
      }));
      if (settings.pauseOnMistakes && isBadGrade(g.grade)) setPaused(true);
    },
    [settings.pauseOnMistakes],
  );

  const toggleSelect = (c: Card) => {
    const k = discardCount(game.rules);
    setSelected((sel) => (sel.includes(c) ? sel.filter((x) => x !== c) : sel.length < k ? [...sel, c] : [...sel.slice(1), c]));
  };

  const discard = useCallback(() => {
    const before = gameRef.current;
    if (before.phase !== 'discard' || before.discards[0] || selected.length !== discardCount(before.rules)) return;
    setHint(null);
    setGame(step(before, [{ type: 'discard', player: 0, cards: selected }]));
    setSelected([]);
    if (settings.liveFeedback) {
      // Grade with the same analysis the hint showed, if you asked for one here.
      const an = hint && hint.state === before && 'endgameNeed' in hint.an ? hint.an : analyzeDiscard(before, 0);
      grade(before, explainDiscard(before, 0, an, selected), an, selected);
    }
  }, [selected, settings.liveFeedback, grade, hint]);

  const play = useCallback(
    (c: Card) => {
      const before = gameRef.current;
      if (before.phase !== 'play' || before.turn !== 0) return;
      setHint(null);
      setGame(step(before, [{ type: 'play', card: c }]));
      if (settings.liveFeedback) {
        const an = hint && hint.state === before && !('endgameNeed' in hint.an) ? hint.an : analyzePeg(before, 0);
        if (an.options.length > 1) grade(before, explainPeg(before, 0, an, c), an, c);
      }
    },
    [settings.liveFeedback, grade, hint],
  );

  /** Counting practice: submit your count for the current show item. */
  const submitCount = (n: number) => setClaim(n);
  const finishCount = () => {
    const g = gameRef.current;
    if (g.phase !== 'show') return;
    setGame(step(g, [{ type: 'count', claimed: claim ?? undefined }]));
    setClaim(null);
  };
  /** Skip the wait on an automatic count. */
  const nextCount = () => {
    const g = gameRef.current;
    if (g.phase === 'show' && !humanCounts) setGame(step(g, [{ type: 'count' }]));
  };

  const requestHint = () => {
    const g = gameRef.current;
    if (g.phase === 'discard' && !g.discards[0]) {
      const an = analyzeDiscard(g, 0);
      setHint({ ex: explainDiscard(g, 0, an), an, state: g });
    } else if (g.phase === 'play' && g.turn === 0) {
      const an = analyzePeg(g, 0);
      setHint({ ex: explainPeg(g, 0, an), an, state: g });
    }
  };

  const takeBack = () => {
    if (!feedback) return;
    const before = feedback.before;
    setGame(before);
    // Forget everything from the taken-back decision on.
    setDecisions((d) => {
      const i = d.findIndex((x) => x.state === before && x.player === 0);
      return i >= 0 ? d.slice(0, i) : d;
    });
    setFeedback(null);
    setPaused(false);
    setSelected([]);
  };

  const nextHand = () => {
    const g = gameRef.current;
    setHistory((h) => [...h, { hand: g.handNumber, final: g, decisions }]);
    setDecisions([]);
    setGame(deal(g, (g.dealer + 1) % g.rules.numPlayers));
    setFeedback(null);
    setHint(null);
    setSelected([]);
  };

  const currentShowScore = showItem ? showScore(game, showItem) : null;

  return {
    settings,
    setSettings,
    game,
    selected,
    toggleSelect,
    discard,
    play,
    hint,
    requestHint,
    feedback,
    paused,
    resume: () => setPaused(false),
    takeBack,
    tally,
    history,
    nextHand,
    newMatch,
    showItem,
    humanCounts,
    claim,
    submitCount,
    finishCount,
    nextCount,
    currentShowScore,
    decisions,
    currentLog: { hand: game.handNumber, final: game, decisions } as HandLog,
    setSuspended,
  };
}

export type CribGame = ReturnType<typeof useCribGame>;
