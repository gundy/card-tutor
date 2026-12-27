import type { ReactNode } from 'react';

export interface ShellTab<T extends string> {
  id: T;
  label: string;
}

export interface SiblingLink {
  label: string;
  href: string;
}

/** Top bar with title, tabs and links to the sibling tutor sites. */
export function AppShell<T extends string>({
  title,
  logo,
  tabs,
  tab,
  onTab,
  links = [],
  children,
}: {
  title: string;
  logo?: ReactNode;
  tabs: ShellTab<T>[];
  tab: T;
  onTab: (t: T) => void;
  links?: SiblingLink[];
  children: ReactNode;
}) {
  return (
    <div className="app">
      <header className="topbar">
        <h1>
          {logo && <span className="logo">{logo}</span>} {title}
        </h1>
        <nav>
          {tabs.map((t) => (
            <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => onTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        {links.length > 0 && (
          <div className="sibling-links">
            {links.map((l) => (
              <a key={l.href} href={l.href}>
                {l.label} →
              </a>
            ))}
          </div>
        )}
      </header>
      <main>{children}</main>
    </div>
  );
}
