import type { LeaderboardEntry } from '../domain/leaderboard.ts';

interface LeaderboardScreenProps {
  entries: readonly LeaderboardEntry[];
  onBack: () => void;
}

function titleFromId(value: string): string {
  return value.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

export function LeaderboardScreen({ entries, onBack }: LeaderboardScreenProps) {
  return (
    <div className="screen-stack">
      <button className="back-link" onClick={onBack}><span aria-hidden="true">←</span> Back</button>
      <section className="page-heading"><p className="eyebrow">LOCAL RESULTS</p><h1>Leaderboard</h1><p>Your best rounds, ranked by score.</p></section>
      {entries.length === 0 ? <div className="empty-card"><span aria-hidden="true">♛</span><strong>No scores yet</strong><p>Complete a level and your result will appear here.</p></div> : (
        <div className="leaderboard-list">
          {entries.map((entry, index) => <article className="leaderboard-row" key={`${entry.category_l1}-${entry.category_l2}-${entry.category_l3}-${entry.level}-${entry.completedAt}-${index}`}>
            <span className={`leaderboard-place ${index < 3 ? 'podium-place' : ''}`}>{String(index + 1).padStart(2, '0')}</span>
            <span className="leaderboard-description"><strong>{titleFromId(entry.category_l1)} / {titleFromId(entry.category_l2)} / {titleFromId(entry.category_l3)} · Level {entry.level}</strong><small>{entry.correctCount}/10 correct · {new Date(entry.completedAt).toLocaleDateString('en-US')}</small></span>
            <strong className="leaderboard-score">{entry.score}<small>pts</small></strong>
          </article>)}
        </div>
      )}
    </div>
  );
}
