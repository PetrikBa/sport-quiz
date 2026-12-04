import type { QuestionCatalogManifest } from '../data/questionCatalog.ts';
import type { ProgressEntry } from '../domain/progress.ts';
import type { CategoryPath, Level } from '../domain/question.ts';
import { buildMenuTierViewStates, SPORT_OPTIONS } from './menuCatalogState.ts';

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
