import type { Category, Level, Subcategory } from './question.ts';

export const LEADERBOARD_LIMIT = 100;

export interface LeaderboardEntry {
  category: Category;
  subcategory: Subcategory;
  level: Level;
  score: number;
  correctCount: number;
  completedAt: number;
}

export function sortLeaderboard(entries: readonly LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries]
    .sort((left, right) =>
      right.score - left.score ||
      right.correctCount - left.correctCount ||
      left.completedAt - right.completedAt,
    )
    .slice(0, LEADERBOARD_LIMIT);
}
