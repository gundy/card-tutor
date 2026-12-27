import { useState } from 'react';
import { AppShell } from '@tutor/ui';
import { useGame } from './ui/useGame';
import { PlayView } from './ui/PlayView';
import { DrillsView } from './ui/DrillsView';
import { LearnView } from './ui/LearnView';

type Tab = 'play' | 'drills' | 'learn';

// Link to the sibling site: set VITE_CRIBBAGE_URL at build time; in development it defaults to the local dev server.
const CRIBBAGE_URL: string | undefined = import.meta.env.VITE_CRIBBAGE_URL || (import.meta.env.DEV ? 'http://localhost:5174/' : undefined);

export default function App() {
  const [tab, setTab] = useState<Tab>('play');
  const game = useGame();
  return (
    <AppShell
      title="Euchre Tutor"
      logo="♠♥"
      tabs={[
        { id: 'play', label: 'Play' },
        { id: 'drills', label: 'Drills' },
        { id: 'learn', label: 'Learn' },
      ]}
      tab={tab}
      onTab={setTab}
      links={CRIBBAGE_URL ? [{ label: 'Cribbage Tutor', href: CRIBBAGE_URL }] : []}
    >
      <div hidden={tab !== 'play'}>
        <PlayView game={game} />
      </div>
      {tab === 'drills' && <DrillsView />}
      {tab === 'learn' && <LearnView />}
    </AppShell>
  );
}
