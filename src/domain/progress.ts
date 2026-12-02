import type { Category, Level, Subcategory } from './question.ts';

export interface ProgressEntry {
  category: Category;
  subcategory: Subcategory;
  level: Level;
  completed: boolean;
  bestScore: number;
  bestCorrectCount: number;
  attempts: number;
}

export interface LevelResultRecord {
  category: Category;
  subcategory: Subcategory;
  level: Level;
  score: number;
  correctCount: number;
}

export function progressKey(entry: Pick<ProgressEntry, 'category' | 'subcategory' | 'level'>): string {
  return JSON.stringify([entry.category, entry.subcategory, entry.level]);
}

export function calculateProgressRank(progress: readonly ProgressEntry[]): number {
  return 1 + new Set(progress.filter((entry) => entry.completed).map(progressKey)).size;
}

export function getUnlockedLevels(
  category: Category,
  subcategory: Subcategory,
  progress: readonly ProgressEntry[],
): Level[] {
  const completed = new Set(
    progress
      .filter((entry) => entry.category === category && entry.subcategory === subcategory && entry.completed)
      .map((entry) => entry.level),
  );
  const unlocked: Level[] = [1];
  for (let level = 2; level <= 10; level += 1) {
    const previousLevel = (level - 1) as Level;
    if (!completed.has(previousLevel)) break;
    unlocked.push(level as Level);
  }
  return unlocked;
}

export function incrementAttempt(
  progress: readonly ProgressEntry[],
  key: Pick<ProgressEntry, 'category' | 'subcategory' | 'level'>,
): ProgressEntry[] {
  const keyString = progressKey(key);
  const existing = progress.find((entry) => progressKey(entry) === keyString);
  if (existing) {
    return progress.map((entry) =>
      progressKey(entry) === keyString ? { ...entry, attempts: entry.attempts + 1 } : entry,
    );
  }
  return [...progress, { ...key, completed: false, bestScore: 0, bestCorrectCount: 0, attempts: 1 }];
}

export function applyLevelResult(
  progress: readonly ProgressEntry[],
  result: LevelResultRecord,
): ProgressEntry[] {
  const keyString = progressKey(result);
  const existing = progress.find((entry) => progressKey(entry) === keyString);
  if (!existing) {
    return [...progress, {
      ...result,
      completed: result.correctCount >= 7,
      bestScore: result.score,
      bestCorrectCount: result.correctCount,
      attempts: 0,
    }];
  }
  return progress.map((entry) => progressKey(entry) === keyString
    ? {
        ...entry,
        completed: entry.completed || result.correctCount >= 7,
        bestScore: Math.max(entry.bestScore, result.score),
        bestCorrectCount: Math.max(entry.bestCorrectCount, result.correctCount),
      }
    : entry);
}
