import type { CanonicalLevelKey, CategoryPath, Level } from './question.ts';

export interface ProgressEntry extends CanonicalLevelKey {
  completed: boolean;
  bestScore: number;
  bestCorrectCount: number;
  attempts: number;
}

export interface LevelResultRecord extends CanonicalLevelKey {
  score: number;
  correctCount: number;
}

export function progressKey(entry: CanonicalLevelKey): string {
  return JSON.stringify([entry.category_l1, entry.category_l2, entry.category_l3, entry.level]);
}

export function calculateProgressRank(progress: readonly ProgressEntry[]): number {
  return 1 + new Set(progress.filter((entry) => entry.completed).map(progressKey)).size;
}

export function getUnlockedLevels(
  path: CategoryPath,
  progress: readonly ProgressEntry[],
): Level[] {
  const completed = new Set(
    progress
      .filter((entry) =>
        entry.category_l1 === path.category_l1 &&
        entry.category_l2 === path.category_l2 &&
        entry.category_l3 === path.category_l3 &&
        entry.completed)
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
  key: CanonicalLevelKey,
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
      category_l1: result.category_l1,
      category_l2: result.category_l2,
      category_l3: result.category_l3,
      level: result.level,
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
