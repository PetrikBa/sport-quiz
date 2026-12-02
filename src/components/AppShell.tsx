import type { ReactNode } from 'react';

interface AppShellProps {
  adsRemoved: boolean;
  rank: number;
  onHome: () => void;
  children: ReactNode;
}

export function AppShell({ adsRemoved, rank, onHome, children }: AppShellProps) {
  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand-mark" onClick={onHome} aria-label="Navigate to home">
          <span className="brand-icon" aria-hidden="true">⚽</span>
          <span>SPORT<span className="brand-highlight">QUIZ</span></span>
        </button>
        <div className="rank-chip"><span className="rank-star">✦</span> RANK {rank}</div>
      </header>
      <main className="app-main">{children}</main>
      {!adsRemoved && (
        <aside className="banner-slot" aria-label="Reserved ad space">
          <span className="banner-slot-label">AD SPACE</span>
          <span className="banner-slot-size">7% of viewport height</span>
        </aside>
      )}
    </div>
  );
}
