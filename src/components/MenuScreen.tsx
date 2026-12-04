import type { QuestionCatalogManifest } from '../data/questionCatalog.ts';
import type { ProgressEntry } from '../domain/progress.ts';
import type { CategoryPath, Level } from '../domain/question.ts';
import { buildMenuTierViewStates, SPORT_OPTIONS } from './menuCatalogState.ts';

type SportId = (typeof SPORT_OPTIONS)[number]['id'];

function SportIcon({ sport }: { sport: SportId }) {
  return (
    <span className={`sport-icon sport-icon-${sport}`} aria-hidden="true">
      <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" focusable="false">
        {sport === 'football' && <>
          <circle cx="16" cy="16" r="12" />
          <path d="m16 9 5 3.6-1.9 5.8h-6.2L11 12.6 16 9Z" />
          <path d="m16 9 .1-5M11 12.6 6.3 10M12.9 18.4l-1.8 5.3M19.1 18.4l4.8 3.5M21 12.6l4.7-2.1" />
        </>}
        {sport === 'hockey' && <>
          <path d="m10 5 12 17M10 5l-2 1.4 11 16.1" />
          <path d="m18.8 21.2 4.7-3.1 2.2 3.3-4.7 3.1Z" />
          <ellipse cx="15" cy="27" rx="7" ry="2.3" />
          <path d="M8 27v1.5c0 1.3 14 1.3 14 0V27" />
        </>}
        {sport === 'tennis' && <>
          <g transform="rotate(-30 11 11)">
            <ellipse cx="11" cy="11" rx="6.4" ry="8.3" />
            <g strokeWidth="1.1" opacity=".8">
              <path d="M5.5 7.5h11M4.8 10.5h12.4M5.2 13.5h11.6M7.5 4.5v13M10.5 3v16M13.5 4.5v13" />
            </g>
          </g>
          <path d="m15.4 17.4 8.1 10.2m-2.2-.2 2.7.4-.2-2.7" />
          <circle className="tennis-ball-shape" cx="24.7" cy="6.1" r="3.4" fill="#d3f36b" />
          <path className="tennis-ball-seam" d="M22.8 4.1c2 1 2.9 2.8 1.9 4.8" fill="none" stroke="#fff" strokeWidth="1.2" />
        </>}
        {sport === 'basketball' && <>
          <circle cx="16" cy="16" r="12" />
          <path d="M4.3 13.2c5.2 1.5 9.7 5.9 11.7 14.6M27.7 13.2C22.5 14.7 18 19.1 16 27.8M16 4v24M4 16h24" />
        </>}
      </svg>
    </span>
  );
}

interface MenuScreenProps {
  hasSession: boolean;
  completedQuizzes: number;
  progress: readonly ProgressEntry[];
  manifest: QuestionCatalogManifest | null;
  catalogStatus: 'loading' | 'ready' | 'error';
  catalogError: string | null;
  onRetryManifest: () => void;
  onContinue: () => void;
  onStartQuiz: (path: CategoryPath, quiz: Level) => void;
  onLeaderboard: () => void;
  onNoAds: () => void;
  onSettings: () => void;
}

export function MenuScreen({
  hasSession,
  completedQuizzes,
  progress,
  manifest,
  catalogStatus,
  catalogError,
  onRetryManifest,
  onContinue,
  onStartQuiz,
  onLeaderboard,
  onNoAds,
  onSettings,
}: MenuScreenProps) {
  const tierStates = manifest ? buildMenuTierViewStates(manifest, progress) : [];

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

      <nav className="sport-switcher" role="tablist" aria-label="Choose a sport">
        {SPORT_OPTIONS.map((sport) => {
          const active = !sport.disabled;
          return (
          <button
            key={sport.id}
            className={`sport-tab ${active ? 'sport-tab-active' : 'sport-tab-soon'}`}
            role="tab"
            aria-selected={active}
            aria-disabled={sport.disabled}
            disabled={sport.disabled}
          >
            <SportIcon sport={sport.id} />
            <span>{sport.label}</span>
            {active ? <small>Active</small> : <small>Coming soon</small>}
          </button>
          );
        })}
      </nav>

      {catalogStatus === 'loading' && <div className="empty-card"><strong>Loading quiz catalog...</strong></div>}
      {catalogStatus === 'error' && <div className="empty-card"><strong>Quiz catalog unavailable</strong><p>{catalogError}</p><button className="primary-button" onClick={onRetryManifest}>Try again</button></div>}

      {manifest && (
        <section className="tier-catalog" aria-label="Football tiers and quizzes">
          <div className="section-heading">
            <div><p className="eyebrow">FOOTBALL</p><h2>Choose a tier</h2></div>
            <span className="section-count">{tierStates.length} tiers</span>
          </div>

          {tierStates.map(({ tier, unlocked: tierUnlocked, completedCount, unlockCompletedCount, unlockRequiredCount, quizzes }) => {
            const path: CategoryPath = { category_l1: tier.category_l1, category_l2: tier.category_l2, category_l3: tier.category_l3 };
            return (
              <article className={`tier-panel ${tierUnlocked ? '' : 'tier-panel-locked'}`} key={tier.tierId}>
                <header className="tier-panel-heading">
                  <div>
                    <p className="eyebrow">TIER {tier.order}</p>
                    <h3>{tier.title}</h3>
                  </div>
                  <span className={`tier-state ${tierUnlocked ? 'tier-state-open' : 'tier-state-locked'}`}>
                    {tierUnlocked ? 'Unlocked' : 'Locked'}
                  </span>
                </header>
                <div className="tier-progress-copy">
                  {unlockCompletedCount !== null
                    ? <><strong>{unlockCompletedCount}/{unlockRequiredCount}</strong> quizzes completed to unlock {tier.title}</>
                    : <><strong>{completedCount}/10</strong> quizzes completed</>}
                </div>
                <div className="levels-grid tier-quiz-grid">
                  {quizzes.map((quiz) => {
                    const playable = quiz.canStart;
                    const stateLabel = quiz.state === 'coming-soon'
                      ? 'Coming soon'
                      : `${quiz.state[0].toUpperCase()}${quiz.state.slice(1)}`;

                    return (
                      <button
                        key={quiz.level}
                        className={`level-card tier-quiz-card ${quiz.completed ? 'level-completed' : ''} ${playable ? '' : 'level-locked'} ${!quiz.available ? 'level-incomplete' : ''}`}
                        disabled={!playable}
                        onClick={() => onStartQuiz(path, quiz.level)}
                        aria-label={`Quiz ${quiz.level}: ${quiz.title}, ${stateLabel}`}
                      >
                        <span className="level-number">{String(quiz.level).padStart(2, '0')}</span>
                        <span className={`quiz-state-label ${!quiz.available ? 'quiz-state-soon' : quiz.completed ? 'quiz-state-complete' : quiz.unlocked ? 'quiz-state-open' : ''}`}>
                          {stateLabel}
                        </span>
                        <span className="level-label">QUIZ {quiz.level}</span>
                        <span className="level-detail">{quiz.available ? quiz.title : 'Coming soon'}</span>
                        {quiz.completed && quiz.bestCorrectCount !== null && <span className="quiz-best-score">Best {quiz.bestCorrectCount}/10</span>}
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {hasSession && (
        <button className="continue-card" onClick={onContinue}>
          <span className="continue-icon" aria-hidden="true">▶</span>
          <span className="continue-text"><strong>Continue playing</strong><small>Pick up where you left off</small></span>
          <span className="arrow-mark" aria-hidden="true">↗</span>
        </button>
      )}

      <div className="menu-progress-card">
        <span className="menu-progress-icon" aria-hidden="true">↗</span>
        <span><small>QUIZZES COMPLETED</small><strong>{completedQuizzes} <i>/ {tierStates.length * 10}</i></strong></span>
        <span className="menu-progress-copy">Every quiz<br />takes you higher</span>
      </div>

      <section className="secondary-actions">
        <button className="secondary-card" onClick={onSettings}><span className="secondary-icon trophy-icon" aria-hidden="true">⚙</span><span><strong>Settings</strong><small>Vibration and preferences</small></span><span className="arrow-mark" aria-hidden="true">↗</span></button>
        <button className="secondary-card" onClick={onLeaderboard}><span className="secondary-icon trophy-icon" aria-hidden="true">♛</span><span><strong>Leaderboard</strong><small>Top scores</small></span><span className="arrow-mark" aria-hidden="true">↗</span></button>
        <button className="secondary-card" onClick={onNoAds}><span className="secondary-icon no-ads-icon" aria-hidden="true">✦</span><span><strong>Go ad-free</strong><small>One-time purchase, approx. €3</small></span><span className="arrow-mark" aria-hidden="true">↗</span></button>
      </section>
      <p className="offline-note"><span aria-hidden="true">●</span> Play offline anytime</p>
    </div>
  );
}
