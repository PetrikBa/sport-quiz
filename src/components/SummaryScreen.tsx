import type { SummaryDisplayState } from '../domain/gameTypes.ts';
import { getNextLevel } from '../domain/scoring.ts';

interface SummaryScreenProps {
  game: SummaryDisplayState;
  rank: number;
  nextLevelAvailable: boolean;
  onPlayAgain: () => void;
  onNextLevel: () => void;
  onLevels: () => void;
  onLeaderboard: () => void;
}

export function SummaryScreen({ game, rank, nextLevelAvailable, onPlayAgain, onNextLevel, onLevels, onLeaderboard }: SummaryScreenProps) {
  const nextLevel = getNextLevel(game.level);
  return (
    <div className="screen-stack summary-stack">
      <p className="eyebrow">LEVEL {game.level} · ZHRNUTIE</p>
      <section className={`summary-hero ${game.passed ? 'summary-pass' : 'summary-fail'}`}>
        <span className="summary-medal" aria-hidden="true">{game.passed ? '✦' : '↻'}</span>
        <p className="eyebrow">{game.passed ? 'LEVEL COMPLETE' : 'KEEP PRACTICING'}</p>
        <h1>{game.passed ? 'Great game!' : 'Every try counts.'}</h1>
        <div className="summary-score">{game.score}<small>bodov</small></div>
      </section>
      <div className="summary-stats">
        <div><span className="eyebrow">CORRECT ANSWERS</span><strong>{game.correctCount}<small> / 10</small></strong></div>
        <div><span className="eyebrow">ACCURACY</span><strong>{game.correctCount * 10}<small> %</small></strong></div>
        <div><span className="eyebrow">YOUR RANK</span><strong>{rank}</strong></div>
      </div>
      {game.passed && nextLevel !== null && game.nextLevelUnlocked && nextLevelAvailable && <button className="primary-button full-button" onClick={onNextLevel}>Next level {nextLevel} <span aria-hidden="true">→</span></button>}
      <button className="secondary-action-button" onClick={onPlayAgain}>↻ <span>Play this level again</span></button>
      <button className="secondary-action-button" onClick={onLeaderboard}>♛ <span>View leaderboard</span></button>
      <button className="text-button" onClick={onLevels}>Back to level selection</button>
    </div>
  );
}
