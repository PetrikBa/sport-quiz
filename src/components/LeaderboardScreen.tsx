import type { LeaderboardEntry } from '../domain/leaderboard.ts';
import { SUBCATEGORY_LABELS } from '../data/questionCatalog.ts';

interface LeaderboardScreenProps {
  entries: readonly LeaderboardEntry[];
  onBack: () => void;
}

export function LeaderboardScreen({ entries, onBack }: LeaderboardScreenProps) {
  return (
    <div className="screen-stack">
      <button className="back-link" onClick={onBack}><span aria-hidden="true">←</span> Back</button>
      <section className="page-heading"><p className="eyebrow">LOCAL RESULTS</p><h1>Leaderboard</h1><p>Your best rounds, ranked by score.</p></section>
      {entries.length === 0 ? <div className="empty-card"><span aria-hidden="true">♛</span><strong>No scores yet</strong><p>Complete a level and your result will appear here.</p></div> : (
        <div className="leaderboard-list">
          {entries.map((entry, index) => <article className="leaderboard-row" key={`${entry.category}-${entry.subcategory}-${entry.level}-${entry.completedAt}-${index}`}>
            <span className={`leaderboard-place ${index < 3 ? 'podium-place' : ''}`}>{String(index + 1).padStart(2, '0')}</span>
            <span className="leaderboard-description"><strong>{SUBCATEGORY_LABELS[entry.subcategory]} · Level {entry.level}</strong><small>{entry.correctCount}/10 correct · {new Date(entry.completedAt).toLocaleDateString('en-US')}</small></span>
            <strong className="leaderboard-score">{entry.score}<small>b</small></strong>
          </article>)}
        </div>
      )}
    </div>
  );
}
