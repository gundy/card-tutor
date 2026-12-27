import type { ReactNode } from 'react';

export function Modal({ children, wide, className = '' }: { children: ReactNode; wide?: boolean; className?: string }) {
  return (
    <div className={`modal-backdrop ${className}`}>
      <div className={`modal ${wide ? 'wide' : ''}`}>{children}</div>
    </div>
  );
}

export function Panel({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`panel ${className}`}>
      {title && <h3>{title}</h3>}
      {children}
    </div>
  );
}
