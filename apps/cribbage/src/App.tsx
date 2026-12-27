import { useState } from 'react';
import { AppShell } from '@tutor/ui';
import { useCribGame } from './ui/useCribGame';
import { PlayView } from './ui/PlayView';
import { DrillsView } from './ui/DrillsView';
import { LearnView } from './ui/LearnView';

type Tab = 'play' | 'drills' | 'learn';

// Link to the sibling site: set VITE_EUCHRE_URL at build time; in development it defaults to the local dev server.
const EUCHRE_URL: string | undefined = import.meta.env.VITE_EUCHRE_URL || (import.meta.env.DEV ? 'http://localhost:5173/' : undefined);

export default function App() {
  const [tab, setTab] = useState<Tab>('play');
  const g = useCribGame();
  return (
    <AppShell
      title="Cribbage Tutor"
      logo="♣♦"
      tabs={[
        { id: 'play', label: 'Play' },
        { id: 'drills', label: 'Drills' },
        { id: 'learn', label: 'Learn' },
      ]}
      tab={tab}
      onTab={setTab}
      links={EUCHRE_URL ? [{ label: 'Euchre Tutor', href: EUCHRE_URL }] : []}
    >
      <div hidden={tab !== 'play'}>
        <PlayView g={g} />
      </div>
      {tab === 'drills' && <DrillsView />}
      {tab === 'learn' && <LearnView />}
    </AppShell>
  );
}
