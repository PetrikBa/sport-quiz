import { getCatalogLevel } from '../data/questionCatalog.ts';
import type { QuestionCatalogManifest } from '../data/questionCatalog.ts';
import type { ProgressEntry } from '../domain/progress.ts';
import type { CategoryPath, Level } from '../domain/question.ts';

const LEVELS: readonly Level[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

interface LevelsScreenProps {
  path: CategoryPath;
  manifest: QuestionCatalogManifest | null;
  progress: readonly ProgressEntry[];
  unlockedLevels: readonly Level[];
  resumableLevel: Level | null;
  onBack: () => void;
  onStart: (level: Level) => void;
  onResume: () => void;
}

function titleFromId(value: string): string {
  return value.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

export function LevelsScreen({ path, manifest, progress, unlockedLevels, resumableLevel, onBack, onStart, onResume }: LevelsScreenProps) {
  const entries = progress.filter((entry) =>
    entry.category_l1 === path.category_l1 && entry.category_l2 === path.category_l2 && entry.category_l3 === path.category_l3);
  const completedCount = entries.filter((entry) => entry.completed).length;
  return (
    <div className="screen-stack">
      <button className="back-link" onClick={onBack}><span aria-hidden="true">←</span> All quizzes</button>
      <section className="page-heading">
        <p className="eyebrow">{titleFromId(path.category_l1).toUpperCase()} / {titleFromId(path.category_l2).toUpperCase()} / {titleFromId(path.category_l3).toUpperCase()}</p>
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
          const content = manifest ? getCatalogLevel(manifest, { ...path, level }) : undefined;
          const available = content?.status === 'available' && content.questionCount >= 10;
          const unlocked = unlockedLevels.includes(level);
          const playable = available && unlocked;
          const detail = !available ? 'Coming soon' : entry?.completed ? `Best ${entry.bestCorrectCount}/10` : entry ? `Best ${entry.bestCorrectCount}/10` : unlocked ? 'Ready' : 'Locked';
          return (
            <button
              key={level}
              className={`level-card ${entry?.completed ? 'level-completed' : ''} ${!unlocked ? 'level-locked' : ''} ${!available ? 'level-incomplete' : ''}`}
              disabled={!playable}
              onClick={() => onStart(level)}
              aria-label={`Level ${level}${!available ? ', coming soon' : unlocked ? '' : ', locked'}`}
            >
              <span className="level-number">{String(level).padStart(2, '0')}</span>
              <span className="level-status">{entry?.completed ? '✓' : !available ? '…' : unlocked ? '→' : '⛒'}</span>
              <span className="level-label">LEVEL {level}</span>
              <span className="level-detail">{detail}</span>
              {entry && entry.bestScore > 0 && <span className="level-score">{entry.bestScore} pts</span>}
            </button>
          );
        })}
      </div>
      <p className="screen-footnote">Complete the previous level to unlock the next one.</p>
    </div>
  );
}
