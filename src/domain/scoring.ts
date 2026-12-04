import type { Level } from './question.ts';

export const BASE_CORRECT_ANSWER_POINTS = 100;
export const POINTS_PER_REMAINING_SECOND = 10;
export const LEVEL_PASS_THRESHOLD = 8;
export const QUESTIONS_PER_LEVEL = 10;

export function calculateAnswerPoints(isCorrect: boolean, remainingMs: number): number {
  if (!isCorrect) return 0;
  const remainingWholeSeconds = Math.floor(Math.max(0, remainingMs) / 1_000);
  return BASE_CORRECT_ANSWER_POINTS + remainingWholeSeconds * POINTS_PER_REMAINING_SECOND;
}

export function hasPassedLevel(correctCount: number): boolean {
  return correctCount >= LEVEL_PASS_THRESHOLD;
}

export function isLevelUnlocked(level: Level, completedLevels: readonly Level[]): boolean {
  return level === 1 || completedLevels.includes((level - 1) as Level);
}

export function getNextLevel(level: Level): Level | null {
  return level < 10 ? (level + 1) as Level : null;
}

export function calculateRank(completedLevels: readonly Level[]): number {
  return 1 + new Set(completedLevels).size;
}
