import { getCatalogLevel, getPopularViews } from '../data/questionCatalog.ts';
import type { PopularItem, QuestionCatalogManifest } from '../data/questionCatalog.ts';
import type { CategoryPath } from '../domain/question.ts';

interface MenuScreenProps {
  hasSession: boolean;
  completedLevels: number;
  manifest: QuestionCatalogManifest | null;
  catalogStatus: 'loading' | 'ready' | 'error';
  catalogError: string | null;
  onRetryManifest: () => void;
  onContinue: () => void;
  onSelectPath: (path: CategoryPath) => void;
  onStartPopular: (item: PopularItem) => void;
  onLeaderboard: () => void;
  onNoAds: () => void;
  onSettings: () => void;
}

function titleFromId(value: string): string {
  return value.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

export function MenuScreen({
  hasSession,
  completedLevels,
  manifest,
  catalogStatus,
  catalogError,
  onRetryManifest,
  onContinue,
  onSelectPath,
  onStartPopular,
  onLeaderboard,
  onNoAds,
  onSettings,
}: MenuScreenProps) {
  const popularViews = manifest ? getPopularViews(manifest) : [];
  return (
    <div className="screen-stack">
      <section className="hero-card">
        <div className="hero-orbit orbit-one" />
        <div className="hero-orbit orbit-two" />
        <p className="eyebrow eyebrow-light">THE CHALLENGE AWAITS</p>
        <h1>How much do<br />you know about <span>football?</span></h1>
        <p className="hero-copy">Test your knowledge. Every goal counts.</p>
        <div className="hero-ball" aria-hidden="true">⚽</div>
      </section>

      {hasSession && (
        <button className="continue-card" onClick={onContinue}>
          <span className="continue-icon" aria-hidden="true">▶</span>
          <span className="continue-text"><strong>Continue playing</strong><small>Pick up where you left off</small></span>
          <span className="arrow-mark" aria-hidden="true">↗</span>
        </button>
      )}

      <div className="menu-progress-card">
        <span className="menu-progress-icon" aria-hidden="true">↗</span>
        <span><small>LEVELS COMPLETED</small><strong>{completedLevels} <i>/ {manifest?.branches.length ? manifest.branches.length * 10 : 0}</i></strong></span>
        <span className="menu-progress-copy">Progress<br /><strong>Keep going</strong></span>
      </div>

      {catalogStatus === 'loading' && <div className="empty-card"><strong>Loading quiz catalog…</strong></div>}
      {catalogStatus === 'error' && <div className="empty-card"><strong>Quiz catalog unavailable</strong><p>{catalogError}</p><button className="primary-button" onClick={onRetryManifest}>Try again</button></div>}

      {manifest && (
        <>
          <section>
            <div className="section-heading">
              <div><p className="eyebrow">CATEGORIES</p><h2>Choose a quiz</h2></div>
              <span className="section-count">{manifest.branches.length} topics</span>
            </div>
            <div className="subcategory-grid">
              {manifest.branches.map((branch, index) => {
                const path: CategoryPath = {
                  category_l1: branch.category_l1,
                  category_l2: branch.category_l2,
                  category_l3: branch.category_l3,
                };
                const levelOne = getCatalogLevel(manifest, { ...path, level: 1 });
                const available = levelOne?.status === 'available';
                return (
                  <button className={`subcategory-card ${available ? '' : 'subcategory-unavailable'}`} key={`${branch.category_l1}/${branch.category_l2}/${branch.category_l3}`} onClick={() => onSelectPath(path)}>
                    <span className={`subcategory-symbol symbol-${index % 5}`} aria-hidden="true">{['◉', '◷', '⌖', '◌', '⚽'][index % 5]}</span>
                    <span className="subcategory-name">{titleFromId(branch.category_l3)}</span>
                    <span className="subcategory-meta">{titleFromId(branch.category_l1)} · {titleFromId(branch.category_l2)}</span>
                    <span className="card-chevron" aria-hidden="true">›</span>
                  </button>
                );
              })}
            </div>
          </section>

          {popularViews.map((popular) => (
            <section key={`${popular.placement}:${popular.selectionPath.join('/')}`}>
              <div className="section-heading"><div><p className="eyebrow">POPULAR · {popular.placement}</p><h2>{popular.title}</h2></div></div>
              <div className="subcategory-grid">
                {popular.items.map((item) => (
                  <button className="subcategory-card" key={`${item.category_l1}/${item.category_l2}/${item.category_l3}/${item.level}`} onClick={() => onStartPopular(item)}>
                    <span className="subcategory-symbol symbol-0" aria-hidden="true">★</span>
                    <span className="subcategory-name">{titleFromId(item.category_l3)}</span>
                    <span className="subcategory-meta">{titleFromId(item.category_l1)} · {titleFromId(item.category_l2)} · Level {item.level}</span>
                    <span className="card-chevron" aria-hidden="true">›</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </>
      )}

      <section className="secondary-actions">
        <button className="secondary-card" onClick={onSettings}><span className="secondary-icon trophy-icon" aria-hidden="true">⚙</span><span><strong>Settings</strong><small>Vibration and preferences</small></span><span className="arrow-mark" aria-hidden="true">↗</span></button>
        <button className="secondary-card" onClick={onLeaderboard}><span className="secondary-icon trophy-icon" aria-hidden="true">♛</span><span><strong>Leaderboard</strong><small>Top scores</small></span><span className="arrow-mark" aria-hidden="true">↗</span></button>
        <button className="secondary-card" onClick={onNoAds}><span className="secondary-icon no-ads-icon" aria-hidden="true">✦</span><span><strong>Go ad-free</strong><small>One-time purchase, approx. €3</small></span><span className="arrow-mark" aria-hidden="true">↗</span></button>
      </section>
      <p className="offline-note"><span aria-hidden="true">●</span> Play offline anytime</p>
    </div>
  );
}
