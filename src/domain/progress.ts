import type { CanonicalLevelKey, CategoryPath, Level } from './question.ts';
import { hasPassedLevel } from './scoring.ts';

export interface TierProgressRule extends CategoryPath {
  tierId: string;
  order: number;
  unlockAfterTier?: string;
  minCompletedQuizzes: number;
}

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

function completedQuizzesInTier(
  tier: TierProgressRule,
  progress: readonly ProgressEntry[],
): Set<Level> {
  return new Set(progress
    .filter((entry) => entry.category_l1 === tier.category_l1 &&
      entry.category_l2 === tier.category_l2 && entry.category_l3 === tier.category_l3 && entry.completed)
    .map((entry) => entry.level));
}

export function isTierUnlocked(
  tier: TierProgressRule,
  tiers: readonly TierProgressRule[],
  progress: readonly ProgressEntry[],
): boolean {
  if (tier.unlockAfterTier === undefined) return tier.minCompletedQuizzes === 0;
  const prerequisite = tiers.find((candidate) =>
    candidate.category_l1 === tier.category_l1 && candidate.tierId === tier.unlockAfterTier);
  if (!prerequisite) return false;
  return completedQuizzesInTier(prerequisite, progress).size >= tier.minCompletedQuizzes;
}

export function getUnlockedQuizzes(
  tier: TierProgressRule,
  tiers: readonly TierProgressRule[],
  progress: readonly ProgressEntry[],
  availableQuizzes: readonly Level[],
): Level[] {
  if (!isTierUnlocked(tier, tiers, progress)) return [];
  const completed = completedQuizzesInTier(tier, progress);
  const available = new Set(availableQuizzes);
  if (!available.has(1)) return [];
  const unlocked: Level[] = [1];
  for (let quiz = 2; quiz <= 10; quiz += 1) {
    const previousQuiz = (quiz - 1) as Level;
    if (!available.has(previousQuiz) || !completed.has(previousQuiz) || !available.has(quiz as Level)) break;
    unlocked.push(quiz as Level);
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
      completed: hasPassedLevel(result.correctCount),
      bestScore: result.score,
      bestCorrectCount: result.correctCount,
      attempts: 0,
    }];
  }
  return progress.map((entry) => progressKey(entry) === keyString
    ? {
        ...entry,
        completed: entry.completed || hasPassedLevel(result.correctCount),
        bestScore: Math.max(entry.bestScore, result.score),
        bestCorrectCount: Math.max(entry.bestCorrectCount, result.correctCount),
      }
    : entry);
}
