import { AVAILABLE_SUBCATEGORIES, getAvailableQuestionCount, SUBCATEGORY_LABELS } from '../data/questionCatalog.ts';
import type { Subcategory } from '../domain/question.ts';

interface MenuScreenProps {
  hasSession: boolean;
  completedLevels: number;
  onContinue: () => void;
  onSelectSubcategory: (subcategory: Subcategory) => void;
  onLeaderboard: () => void;
  onNoAds: () => void;
  onSettings: () => void;
}

export function MenuScreen({ hasSession, completedLevels, onContinue, onSelectSubcategory, onLeaderboard, onNoAds, onSettings }: MenuScreenProps) {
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
        <span><small>LEVELS COMPLETED</small><strong>{completedLevels} <i>/ 50</i></strong></span>
        <span className="menu-progress-copy">Every level<br />takes you higher</span>
      </div>

      <section>
        <div className="section-heading">
          <div><p className="eyebrow">CATEGORY</p><h2>Choose a topic</h2></div>
          <span className="section-count">5 topics</span>
        </div>
        <div className="category-selector" role="group" aria-label="Selected category">
          <span className="category-pill" aria-current="true"><span aria-hidden="true">⚽</span> Football <i>✓</i></span>
        </div>
        <div className="subcategory-grid">
          {AVAILABLE_SUBCATEGORIES.map((subcategory, index) => {
            const count = getAvailableQuestionCount(subcategory, 1);
            const available = count >= 10;
            return (
              <button
                className={`subcategory-card ${available ? '' : 'subcategory-unavailable'}`}
                key={subcategory}
                onClick={() => onSelectSubcategory(subcategory)}
              >
                <span className={`subcategory-symbol symbol-${index}`} aria-hidden="true">{['◉', '◷', '⌖', '◎', '✳'][index]}</span>
                <span className="subcategory-name">{SUBCATEGORY_LABELS[subcategory]}</span>
                <span className="subcategory-meta">{available ? '10 questions · Level 1' : count > 0 ? `${count}/10 questions` : 'Coming soon'}</span>
                <span className="card-chevron" aria-hidden="true">›</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="secondary-actions">
        <button className="secondary-card" onClick={onSettings}>
          <span className="secondary-icon trophy-icon" aria-hidden="true">⚙</span>
          <span><strong>Settings</strong><small>Vibration and preferences</small></span>
          <span className="arrow-mark" aria-hidden="true">↗</span>
        </button>
        <button className="secondary-card" onClick={onLeaderboard}>
          <span className="secondary-icon trophy-icon" aria-hidden="true">♛</span>
          <span><strong>Leaderboard</strong><small>Top scores</small></span>
          <span className="arrow-mark" aria-hidden="true">↗</span>
        </button>
        <button className="secondary-card" onClick={onNoAds}>
          <span className="secondary-icon no-ads-icon" aria-hidden="true">✦</span>
          <span><strong>Go ad-free</strong><small>One-time purchase, approx. €3</small></span>
          <span className="arrow-mark" aria-hidden="true">↗</span>
        </button>
      </section>
      <p className="offline-note"><span aria-hidden="true">●</span> Play offline anytime</p>
    </div>
  );
}
