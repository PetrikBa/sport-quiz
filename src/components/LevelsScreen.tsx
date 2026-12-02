import { getAvailableQuestionCount, SUBCATEGORY_LABELS } from '../data/questionCatalog.ts';
import type { ProgressEntry } from '../domain/progress.ts';
import type { Level, Subcategory } from '../domain/question.ts';

const LEVELS: readonly Level[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

interface LevelsScreenProps {
  subcategory: Subcategory;
  progress: readonly ProgressEntry[];
  unlockedLevels: readonly Level[];
  resumableLevel: Level | null;
  onBack: () => void;
  onStart: (level: Level) => void;
  onResume: () => void;
}

export function LevelsScreen({ subcategory, progress, unlockedLevels, resumableLevel, onBack, onStart, onResume }: LevelsScreenProps) {
  const entries = progress.filter((entry) => entry.subcategory === subcategory);
  const completedCount = entries.filter((entry) => entry.completed).length;
  return (
    <div className="screen-stack">
      <button className="back-link" onClick={onBack}><span aria-hidden="true">←</span> All topics</button>
      <section className="page-heading">
        <p className="eyebrow">FOOTBALL / {SUBCATEGORY_LABELS[subcategory].toUpperCase()}</p>
        <h1>Choose a level</h1>
        <p>Answer 10 questions. You need at least 7 correct answers to unlock the next level.</p>
      </section>
      <div className="progress-summary"><span>Levels completed</span><strong>{completedCount} / 10</strong><div className="mini-progress"><span style={{ width: `${completedCount * 10}%` }} /></div></div>
      {resumableLevel !== null && (
        <button className="continue-card level-resume" onClick={onResume}>
          <span className="continue-icon" aria-hidden="true">▶</span>
          <span className="continue-text"><strong>Resume Level {resumableLevel}</strong><small>Your question and timer will be restored</small></span>
          <span className="arrow-mark" aria-hidden="true">↗</span>
        </button>
      )}
      <div className="levels-grid">
        {LEVELS.map((level) => {
          const entry = entries.find((item) => item.level === level);
          const questionCount = getAvailableQuestionCount(subcategory, level);
          const enoughQuestions = questionCount >= 10;
          const unlocked = unlockedLevels.includes(level);
          return (
            <button
              key={level}
              className={`level-card ${entry?.completed ? 'level-completed' : ''} ${!unlocked ? 'level-locked' : ''} ${unlocked && !enoughQuestions ? 'level-incomplete' : ''}`}
              disabled={!unlocked}
              onClick={() => onStart(level)}
              aria-label={`Level ${level}${!enoughQuestions ? `, only ${questionCount} of 10 questions available` : unlocked ? '' : ', locked'}`}
            >
              <span className="level-number">{String(level).padStart(2, '0')}</span>
              <span className="level-status">{entry?.completed ? '✓' : !enoughQuestions ? '…' : unlocked ? '→' : '⌑'}</span>
              <span className="level-label">LEVEL {level}</span>
              <span className="level-detail">
                {entry?.completed ? `Best ${entry.bestCorrectCount}/10` : !enoughQuestions ? `${questionCount}/10 questions` : entry ? `Best ${entry.bestCorrectCount}/10` : unlocked ? 'Ready' : 'Locked'}
              </span>
              {entry && entry.bestScore > 0 && <span className="level-score">{entry.bestScore} b</span>}
            </button>
          );
        })}
      </div>
      <p className="screen-footnote">Complete the previous level to unlock the next one.</p>
    </div>
  );
}
