import type { CatalogTier } from '../data/questionCatalog.ts';
import type { ProgressEntry } from '../domain/progress.ts';
import type { Level } from '../domain/question.ts';

const QUIZZES: readonly Level[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

interface LevelsScreenProps {
  tier: CatalogTier | null;
  progress: readonly ProgressEntry[];
  unlockedQuizzes: readonly Level[];
  resumableQuiz: Level | null;
  onBack: () => void;
  onStart: (quiz: Level) => void;
  onResume: () => void;
}

export function LevelsScreen({ tier, progress, unlockedQuizzes, resumableQuiz, onBack, onStart, onResume }: LevelsScreenProps) {
  const path = tier;
  const entries = path ? progress.filter((entry) =>
    entry.category_l1 === path.category_l1 && entry.category_l2 === path.category_l2 && entry.category_l3 === path.category_l3) : [];
  const completedCount = entries.filter((entry) => entry.completed).length;
  return (
    <div className="screen-stack">
      <button className="back-link" onClick={onBack}><span aria-hidden="true">←</span> All tiers</button>
      <section className="page-heading">
        <p className="eyebrow">{path ? `TIER ${path.order} / ${path.title.toUpperCase()}` : 'FOOTBALL TIER'}</p>
        <h1>Choose a quiz</h1>
        <p>Each quiz has 10 questions. Pass with at least 8 correct answers to unlock the next quiz.</p>
      </section>
      <div className="progress-summary"><span>Quizzes completed</span><strong>{completedCount} / 10</strong><div className="mini-progress"><span style={{ width: `${completedCount * 10}%` }} /></div></div>
      {resumableQuiz !== null && (
        <button className="continue-card level-resume" onClick={onResume}>
          <span className="continue-icon" aria-hidden="true">▶</span>
          <span className="continue-text"><strong>Resume Quiz {resumableQuiz}</strong><small>Your question and timer will be restored</small></span>
          <span className="arrow-mark" aria-hidden="true">↗</span>
        </button>
      )}
      <div className="levels-grid">
        {QUIZZES.map((quiz) => {
          const entry = entries.find((item) => item.level === quiz);
          const content = path?.quizzes[quiz];
          const available = content?.status === 'available' && content.questionCount === 10;
          const unlocked = unlockedQuizzes.includes(quiz);
          const playable = available && unlocked;
          const detail = !available ? 'Coming soon' : entry?.completed ? `Best ${entry.bestCorrectCount}/10` : entry ? `Best ${entry.bestCorrectCount}/10` : unlocked ? 'Ready' : 'Locked';
          return (
            <button
              key={quiz}
              className={`level-card ${entry?.completed ? 'level-completed' : ''} ${!unlocked ? 'level-locked' : ''} ${!available ? 'level-incomplete' : ''}`}
              disabled={!playable}
              onClick={() => onStart(quiz)}
              aria-label={`Quiz ${quiz}: ${content?.title ?? `Quiz ${quiz}`}${!available ? ', coming soon' : unlocked ? '' : ', locked'}`}
            >
              <span className="level-number">{String(quiz).padStart(2, '0')}</span>
              <span className="level-status">{entry?.completed ? '✓' : !available ? '…' : unlocked ? '→' : '⛒'}</span>
              <span className="level-label">QUIZ {quiz}</span>
              <span className="level-detail">{content?.title ?? detail}</span>
              <span className="level-detail">{detail}</span>
              {entry && entry.bestScore > 0 && <span className="level-score">{entry.bestScore} pts</span>}
            </button>
          );
        })}
      </div>
      <p className="screen-footnote">Complete quizzes in order. Locked tiers open after the required quiz count.</p>
    </div>
  );
}
