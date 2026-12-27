import { useCallback, useEffect, useState } from 'react';
import { CardView, ExplanationView, Panel, isGoodGrade } from '@tutor/ui';
import { type Card, type Rng, newDeck, shuffle, sortCards, cardLabel } from '../engine/cards';
import { type CribState, type NumPlayers, applyAction, dealFixed, discardCount, playable } from '../engine/game';
import { type HandScore, scoreHand } from '../engine/scoring';
import { botAction } from '../ai/bots';
import { type DiscardAnalysis, analyzeDiscard } from '../ai/discard';
import { type PegAnalysis, analyzePeg } from '../ai/pegging';
import { type Explanation, explainDiscard, explainPeg, seatName } from '../ai/explain';
import { Breakdown, CountInput } from './ShowPanel';
import { CribTable } from './CribTable';
import { AnalysisTable } from './PlayView';

type DrillType = 'count' | 'discard' | 'peg';
const INFO: Record<DrillType, { label: string; blurb: string }> = {
  count: { label: 'Counting', blurb: 'Count a hand or crib with its starter.' },
  discard: { label: 'Discarding', blurb: 'Choose what to throw to the crib.' },
  peg: { label: 'Pegging', blurb: 'Choose which card to play during the count.' },
};

interface CountDrill {
  type: 'count';
  hand: Card[];
  starter: Card;
  isCrib: boolean;
  hs: HandScore;
}
interface DiscardDrill {
  type: 'discard';
  s: CribState;
  an: DiscardAnalysis;
}
interface PegDrill {
  type: 'peg';
  s: CribState;
  an: PegAnalysis;
}
type Drill = CountDrill | DiscardDrill | PegDrill;

function randomScores(n: number, rng: Rng): number[] {
  const slots = n === 4 ? 2 : n;
  const endgame = rng() < 0.3;
  return [...Array(slots)].map(() => (endgame ? 95 + Math.floor(rng() * 22) : Math.floor(rng() * 90)));
}

function makeDeal(n: NumPlayers, rng: Rng, dealer: number): CribState {
  const deck = shuffle(newDeck(), rng);
  const per = n === 2 ? 6 : 5;
  const hands = [...Array(n)].map((_, p) => deck.slice(p * per, p * per + per));
  return dealFixed({ numPlayers: n, target: 121, muggins: false }, dealer, hands, randomScores(n, rng), deck[n * per + 1]);
}

function generate(type: DrillType, n: NumPlayers, rng: Rng): Drill {
  if (type === 'count') {
    const d = shuffle(newDeck(), rng);
    const isCrib = rng() < 0.25;
    return { type, hand: d.slice(0, 4), starter: d[4], isCrib, hs: scoreHand(d.slice(0, 4), d[4], isCrib) };
  }
  for (let tries = 0; tries < 50; tries++) {
    const s0 = makeDeal(n, rng, Math.floor(rng() * n));
    if (type === 'discard') {
      const an = analyzeDiscard(s0, 0);
      if (an.options[0].score - an.options[1].score < 0.05 && tries < 40) continue; // obvious ties aren't instructive
      return { type, s: s0, an };
    }
    let s = s0;
    for (let p = 0; p < n; p++) s = applyAction(s, botAction(s, 'solid', rng, p));
    if (s.phase !== 'play') continue;
    const stopAfter = Math.floor(rng() * 5);
    let plays = 0;
    while (s.phase === 'play') {
      if (s.turn === 0 && playable(s, 0).length >= 2 && plays >= stopAfter) break;
      s = applyAction(s, botAction(s, 'solid', rng));
      plays++;
    }
    if (s.phase !== 'play' || s.turn !== 0 || playable(s, 0).length < 2) continue;
    const an = analyzePeg(s, 0, { samples: 300 });
    if (an.options[0].ev - an.options[an.options.length - 1].ev < 0.3 && tries < 40) continue;
    return { type, s, an };
  }
  return generate('count', n, rng);
}

export function DrillsView() {
  const [types, setTypes] = useState<DrillType[]>(['count', 'discard', 'peg']);
  const [n, setN] = useState<NumPlayers>(2);
  const [drill, setDrill] = useState<Drill | null>(null);
  const [answer, setAnswer] = useState<{ ex?: Explanation; claim?: number; chosen?: Card[] | Card } | null>(null);
  const [selected, setSelected] = useState<Card[]>([]);
  const [score, setScore] = useState({ n: 0, good: 0 });
  const [busy, setBusy] = useState(false);

  const next = useCallback(() => {
    setBusy(true);
    setAnswer(null);
    setSelected([]);
    setTimeout(() => {
      const t = types[Math.floor(Math.random() * types.length)];
      setDrill(generate(t, n, Math.random));
      setBusy(false);
    }, 10);
  }, [types, n]);

  useEffect(() => {
    if (!drill) next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const record = (good: boolean) => setScore((s) => ({ n: s.n + 1, good: s.good + (good ? 1 : 0) }));

  const submitCount = (claim: number) => {
    if (!drill || drill.type !== 'count' || answer) return;
    setAnswer({ claim });
    record(claim === drill.hs.total);
  };
  const submitDiscard = () => {
    if (!drill || drill.type !== 'discard' || answer) return;
    const ex = explainDiscard(drill.s, 0, drill.an, selected);
    setAnswer({ ex, chosen: selected });
    record(isGoodGrade(ex.verdict!.grade));
  };
  const submitPeg = (c: Card) => {
    if (!drill || drill.type !== 'peg' || answer) return;
    const ex = explainPeg(drill.s, 0, drill.an, c);
    setAnswer({ ex, chosen: c });
    record(isGoodGrade(ex.verdict!.grade));
  };
  const toggle = (c: Card) => {
    if (drill?.type !== 'discard' || answer) return;
    const k = discardCount(drill.s.rules);
    setSelected((sel) => (sel.includes(c) ? sel.filter((x) => x !== c) : sel.length < k ? [...sel, c] : [...sel.slice(1), c]));
  };

  return (
    <div className="drills-view">
      <Panel title="Drills" className="drill-config">
        <div className="drill-types">
          {(Object.keys(INFO) as DrillType[]).map((t) => (
            <label key={t} className="check" title={INFO[t].blurb}>
              <input
                type="checkbox"
                checked={types.includes(t)}
                onChange={() => setTypes((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : [...ts, t]))}
              />
              {INFO[t].label}
            </label>
          ))}
          <label>
            Players{' '}
            <select value={n} onChange={(e) => setN(Number(e.target.value) as NumPlayers)}>
              <option value={2}>2</option>
              <option value={3}>3</option>
              <option value={4}>4 (partners)</option>
            </select>
          </label>
          <button className="primary" onClick={next} disabled={busy || !types.length}>
            {busy ? 'Dealing…' : drill ? 'Next drill' : 'Start'}
          </button>
        </div>
        {score.n > 0 && (
          <p className="tally">
            Score: {score.good}/{score.n} ({Math.round((score.good / score.n) * 100)}%)
          </p>
        )}
      </Panel>

      {drill?.type === 'count' && (
        <div className="drill-body">
          <div className="main-col">
            <Panel title={drill.isCrib ? 'Count this crib' : 'Count this hand'}>
              <div className="count-drill">
                {sortCards(drill.hand).map((c) => (
                  <CardView key={c} card={c} />
                ))}
                <span className="starter-sep">
                  starter <CardView card={drill.starter} />
                </span>
              </div>
              {drill.isCrib && <p className="muted">It's a crib: a flush only counts if all five cards match.</p>}
              {!answer && <CountInput onSubmit={submitCount} autoFocus />}
            </Panel>
          </div>
          <aside className="side-col">
            {answer && (
              <Panel title="Answer" className="coach">
                <div className={`grade grade-${answer.claim === drill.hs.total ? 'best' : 'mistake'}`}>
                  {answer.claim === drill.hs.total ? `Correct: ${drill.hs.total}.` : `You said ${answer.claim}. It's ${drill.hs.total}.`}
                </div>
                <Breakdown hs={drill.hs} />
                <p className="muted">
                  Count in a fixed order every time: fifteens first ("fifteen two, fifteen four…"), then pairs, runs, flush,
                  nobs.
                </p>
                <button className="primary" onClick={next}>
                  Next drill
                </button>
              </Panel>
            )}
          </aside>
        </div>
      )}

      {drill && drill.type !== 'count' && (
        <div className="drill-body">
          <div className="main-col">
            <div className="drill-prompt">
              {drill.type === 'discard'
                ? `Choose ${discardCount(drill.s.rules)} for ${drill.s.dealer === 0 ? 'your' : `${seatName(drill.s, drill.s.dealer)}'s`} crib.`
                : `Count is ${drill.s.count}. Which card do you play?`}{' '}
              <span className="muted">
                Scores: {drill.s.scores.map((x, i) => `${i === 0 ? 'you' : drill.s.rules.numPlayers === 4 ? 'them' : seatName(drill.s, i)} ${x}`).join(', ')}
              </span>
            </div>
            <CribTable
              s={drill.s}
              reveal={drill.s.hands.map((_, p) => p === 0 || !!answer)}
              selected={selected}
              onCard={answer ? undefined : drill.type === 'discard' ? toggle : submitPeg}
              marks={
                answer && drill.type === 'peg'
                  ? drill.an.best.card === answer.chosen
                    ? [{ card: drill.an.best.card, kind: 'chosen' }]
                    : [
                        { card: drill.an.best.card, kind: 'best' },
                        { card: answer.chosen as Card, kind: 'bad' },
                      ]
                  : []
              }
            />
            {drill.type === 'discard' && !answer && (
              <div className="action-bar">
                <button className="primary" disabled={selected.length !== discardCount(drill.s.rules)} onClick={submitDiscard}>
                  Throw {selected.map(cardLabel).join(' ')}
                </button>
              </div>
            )}
          </div>
          <aside className="side-col">
            {answer?.ex ? (
              <Panel className="coach">
                <ExplanationView ex={answer.ex}>
                  <AnalysisTable an={drill.an} chosen={answer.chosen} />
                </ExplanationView>
                <button className="primary" onClick={next}>
                  Next drill
                </button>
              </Panel>
            ) : (
              <Panel>
                <p className="muted">Make your choice. The coach explains it afterwards.</p>
              </Panel>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
