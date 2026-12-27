// "What if?" exploration: a tree of positions grown from one of the player's past decisions.
// Game-neutral: each game supplies an ExploreAdapter that knows its rules and bots.

import { useCallback, useEffect, useRef, useState } from 'react';

export interface ExploreAdapter<S, A> {
  /** The hand is over (nothing more to explore in this line). */
  isTerminal(s: S): boolean;
  /** Is it the human player's decision in this position? */
  humanToAct(s: S): boolean;
  /** The bots' move (same policy as in the real game). */
  botMove(s: S): Promise<A> | A;
  apply(s: S, a: A): S;
  /** Seat making the next decision. */
  actor(s: S): number;
  /** Short text for an action taken in state s, e.g. "West: Play 9♣". */
  label(s: S, a: A): string;
  /** Identity of an action (to recognise a move that's already been tried). */
  key(a: A): string;
  /** One-line summary of how a (terminal or partial) line turned out. */
  outcome(s: S): string;
}

export interface ExploreNode<S, A> {
  id: number;
  parent: number | null;
  /** Action from the parent's state that leads here (null for the root). */
  action: A | null;
  label: string;
  /** Was the action the human's choice? */
  human: boolean;
  state: S;
  children: number[];
}

/** One recorded step of the real game, used to seed the "as played" line. */
export interface PlayedStep<S, A> {
  state: S;
  action: A;
}

export function useExplorer<S, A>(adapter: ExploreAdapter<S, A>, root: S, asPlayed: PlayedStep<S, A>[], finalState?: S) {
  const nodes = useRef<ExploreNode<S, A>[]>([]);
  const asPlayedLeaf = useRef(0);
  const [, setVersion] = useState(0);
  const [focus, setFocus] = useState(0);
  const [leaf, setLeaf] = useState(0);
  const [busy, setBusy] = useState(false);
  const bump = () => setVersion((v) => v + 1);

  const addChild = useCallback(
    (parentId: number, action: A, next: S, human: boolean): number => {
      const parent = nodes.current[parentId];
      const k = adapter.key(action);
      const existing = parent.children.find((c) => adapter.key(nodes.current[c].action as A) === k);
      if (existing !== undefined) return existing;
      const id = nodes.current.length;
      nodes.current.push({ id, parent: parentId, action, label: adapter.label(parent.state, action), human, state: next, children: [] });
      parent.children.push(id);
      return id;
    },
    [adapter],
  );

  // Build the root and the "as played" line once.
  if (nodes.current.length === 0) {
    nodes.current.push({ id: 0, parent: null, action: null, label: 'Start', human: false, state: root, children: [] });
    let at = 0;
    asPlayed.forEach((step, i) => {
      const next = i + 1 < asPlayed.length ? asPlayed[i + 1].state : (finalState ?? adapter.apply(step.state, step.action));
      at = addChild(at, step.action, next, adapter.humanToAct(step.state));
    });
    asPlayedLeaf.current = at;
  }

  useEffect(() => {
    setLeaf(asPlayedLeaf.current);
    setFocus(0);
  }, []);

  /** Let the bots play on from a node until the human must decide or the hand ends. */
  const advance = useCallback(
    async (from: number): Promise<number> => {
      let at = from;
      for (let guard = 0; guard < 200; guard++) {
        const s = nodes.current[at].state;
        if (adapter.isTerminal(s) || adapter.humanToAct(s)) break;
        // Reuse an existing bot line if this position was explored before.
        const known = nodes.current[at].children.find((c) => !nodes.current[c].human);
        if (known !== undefined) {
          at = known;
          continue;
        }
        const a = await adapter.botMove(s);
        at = addChild(at, a, adapter.apply(s, a), false);
      }
      return at;
    },
    [adapter, addChild],
  );

  /** The human makes a (possibly different) choice at node `at`. */
  const choose = useCallback(
    async (at: number, action: A) => {
      const s = nodes.current[at].state;
      if (!adapter.humanToAct(s)) return;
      setBusy(true);
      try {
        const child = addChild(at, action, adapter.apply(s, action), true);
        const end = await advance(child);
        // Follow the line to its deepest leaf for the branch list.
        setLeaf(deepestLeaf(nodes.current, end));
        setFocus(end);
        bump();
      } finally {
        setBusy(false);
      }
    },
    [adapter, addChild, advance],
  );

  /** Continue a line whose end is not a human decision (e.g. the as-played line of an unfinished hand). */
  const playOn = useCallback(async () => {
    setBusy(true);
    try {
      const end = await advance(leaf);
      setLeaf(end);
      setFocus(end);
      bump();
    } finally {
      setBusy(false);
    }
  }, [advance, leaf]);

  const path = (id: number) => {
    const out: ExploreNode<S, A>[] = [];
    for (let n: ExploreNode<S, A> | undefined = nodes.current[id]; n; n = n.parent === null ? undefined : nodes.current[n.parent]) out.unshift(n);
    return out;
  };

  const leaves = () => nodes.current.filter((n) => n.children.length === 0 && n.id !== 0);

  const selectLeaf = (id: number) => {
    setLeaf(id);
    setFocus(id);
  };

  return {
    nodes: nodes.current,
    root: nodes.current[0],
    focus,
    setFocus,
    leaf,
    selectLeaf,
    choose,
    playOn,
    busy,
    path,
    leaves,
    asPlayedLeaf: asPlayedLeaf.current,
    needsPlayOn: !adapter.isTerminal(nodes.current[leaf]?.state) && !adapter.humanToAct(nodes.current[leaf]?.state),
  };
}

function deepestLeaf<S, A>(nodes: ExploreNode<S, A>[], id: number): number {
  let at = id;
  while (nodes[at].children.length) at = nodes[at].children[0];
  return at;
}

export type Explorer<S, A> = ReturnType<typeof useExplorer<S, A>>;

/** The moves of the current line; click one to view the position at that point. */
export function LineView<S, A>({ ex, onPick }: { ex: Explorer<S, A>; onPick?: (id: number) => void }) {
  const line = ex.path(ex.leaf);
  return (
    <ol className="explore-line">
      <li className={ex.focus === 0 ? 'current' : ''}>
        <button className="link" onClick={() => (onPick ?? ex.setFocus)(0)}>
          Start (your decision)
        </button>
      </li>
      {line.slice(1).map((n) => (
        <li key={n.id} className={`${n.human ? 'human' : ''} ${ex.focus === n.id ? 'current' : ''}`}>
          <button className="link" onClick={() => (onPick ?? ex.setFocus)(n.id)}>
            {n.label}
          </button>
          {n.human && n.parent !== null && ex.nodes[n.parent].children.filter((c) => ex.nodes[c].human).length > 1 && (
            <span className="branch-mark" title="You've tried other moves here">⑂</span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Every line explored so far, with how it turned out. */
export function BranchList<S, A>({ ex, adapter }: { ex: Explorer<S, A>; adapter: ExploreAdapter<S, A> }) {
  const asPlayed = new Set(ex.path(ex.asPlayedLeaf).map((n) => n.id));
  return (
    <table className="stats-table branch-list">
      <thead>
        <tr>
          <th>Line</th>
          <th>Outcome</th>
        </tr>
      </thead>
      <tbody>
        {ex.leaves().map((lf) => {
          const p = ex.path(lf.id);
          const isAsPlayed = lf.id === ex.asPlayedLeaf;
          // Describe a branch by the first human move where it leaves the as-played line.
          const diverge = p.find((n) => !asPlayed.has(n.id));
          const humanMoves = p.filter((n) => n.human && (!diverge || n.id >= diverge.id));
          const label = isAsPlayed
            ? 'As played'
            : `${diverge ? diverge.label : ''}${humanMoves.length > 1 ? ` → ${humanMoves.slice(1).map((n) => n.label.replace(/^You: /, '')).join(' → ')}` : ''}`;
          return (
            <tr key={lf.id} className={lf.id === ex.leaf ? 'chosen' : ''}>
              <td>
                <button className="link" onClick={() => ex.selectLeaf(lf.id)}>
                  {label}
                </button>
              </td>
              <td>{adapter.outcome(lf.state)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
