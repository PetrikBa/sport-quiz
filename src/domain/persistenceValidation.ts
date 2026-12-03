import type { GameState } from './gameTypes.ts';
import { validateQuestionDataset } from './questionValidation.ts';
import type { Level, Subcategory } from './question.ts';
import type { LeaderboardEntry } from './leaderboard.ts';
import { sortLeaderboard } from './leaderboard.ts';
import type { ProgressEntry } from './progress.ts';
import { createDefaultPersistedGameData, PERSISTED_STATE_VERSION } from './persistenceTypes.ts';
import type { PersistedGameData } from './persistenceTypes.ts';

const SUBCATEGORIES: readonly Subcategory[] = ['current', '2010-2020', 'europe', 'usa', 'south-america'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isSubcategory(value: unknown): value is Subcategory {
  return typeof value === 'string' && SUBCATEGORIES.includes(value as Subcategory);
}

function isLevel(value: unknown): value is Level {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isFiniteTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function validSession(value: unknown): value is GameState {
  if (!isRecord(value) || (value.status !== 'question' && value.status !== 'feedback')) return false;
  if (!Array.isArray(value.questions) || value.questions.length !== 10) return false;
  const validatedQuestions = validateQuestionDataset(value.questions);
  if (validatedQuestions.status !== 'success') return false;
  if (!isLevel(value.level) || !value.questions.every((question) => question.level === value.level)) return false;
  if (!Number.isInteger(value.questionIndex) || typeof value.questionIndex !== 'number' || value.questionIndex < 0 || value.questionIndex > 9) return false;
  if (!isFiniteTimestamp(value.questionStartedAt) || !isFiniteTimestamp(value.deadline)) return false;
  if (value.deadline < value.questionStartedAt || !isFiniteTimestamp(value.durationMs) || value.durationMs <= 0) return false;
  if (!isNonNegativeInteger(value.score) || !isNonNegativeInteger(value.correctCount)) return false;
  if (value.correctCount > value.questionIndex + (value.status === 'feedback' ? 1 : 0)) return false;
  if (typeof value.fiftyFiftyUsed !== 'boolean' || !Array.isArray(value.eliminatedOptionIndexes)) return false;
  if (!value.eliminatedOptionIndexes.every((index) => Number.isInteger(index) && typeof index === 'number')) return false;
  if (value.eliminatedOptionIndexes.length > 2 || new Set(value.eliminatedOptionIndexes).size !== value.eliminatedOptionIndexes.length) return false;
  const currentQuestion = value.questions[value.questionIndex];
  if (!currentQuestion || value.eliminatedOptionIndexes.some((index) => index < 0 || index >= currentQuestion.options.length || index === currentQuestion.correctIndex)) return false;
  if (value.eliminatedOptionIndexes.length > 0 && !value.fiftyFiftyUsed) return false;
  if (!Array.isArray(value.completedLevels) || !value.completedLevels.every(isLevel)) return false;

  if (value.status === 'feedback') {
    const feedback = value as Record<string, unknown>;
    if (!['correct', 'incorrect', 'timeout'].includes(String(feedback.outcome))) return false;
    if (!isNonNegativeInteger(feedback.pointsEarned)) return false;
    if (feedback.selectedOptionIndex !== null &&
      (!Number.isInteger(feedback.selectedOptionIndex) || typeof feedback.selectedOptionIndex !== 'number' || feedback.selectedOptionIndex < 0 || feedback.selectedOptionIndex >= currentQuestion.options.length)) return false;
    if (feedback.outcome === 'timeout' && (feedback.selectedOptionIndex !== null || feedback.pointsEarned !== 0)) return false;
    if (feedback.outcome === 'incorrect' && (feedback.selectedOptionIndex === null || feedback.selectedOptionIndex === currentQuestion.correctIndex || feedback.pointsEarned !== 0)) return false;
    if (feedback.outcome === 'correct' && (feedback.selectedOptionIndex !== currentQuestion.correctIndex || feedback.pointsEarned > value.score)) return false;
  }
  return true;
}

function normalizeSession(value: unknown): GameState | null {
  return value === null || !validSession(value) ? null : value;
}

function normalizeProgress(value: unknown): ProgressEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: ProgressEntry[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!isRecord(item) || !isNonEmptyString(item.category) || !isSubcategory(item.subcategory) || !isLevel(item.level)) continue;
    if (typeof item.completed !== 'boolean' || !isNonNegativeInteger(item.bestScore) ||
      !isNonNegativeInteger(item.bestCorrectCount) || item.bestCorrectCount > 10 || !isNonNegativeInteger(item.attempts)) continue;
    if (item.completed !== (item.bestCorrectCount >= 7)) continue;
    const key = JSON.stringify([item.category, item.subcategory, item.level]);
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      category: item.category,
      subcategory: item.subcategory,
      level: item.level,
      completed: item.completed,
      bestScore: item.bestScore,
      bestCorrectCount: item.bestCorrectCount,
      attempts: item.attempts,
    });
  }
  return entries;
}

function normalizeLeaderboard(value: unknown): LeaderboardEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: LeaderboardEntry[] = [];
  for (const item of value) {
    if (!isRecord(item) || !isNonEmptyString(item.category) || !isSubcategory(item.subcategory) || !isLevel(item.level)) continue;
    if (!isNonNegativeInteger(item.score) || !isNonNegativeInteger(item.correctCount) || item.correctCount > 10 || !isFiniteTimestamp(item.completedAt)) continue;
    entries.push({
      category: item.category,
      subcategory: item.subcategory,
      level: item.level,
      score: item.score,
      correctCount: item.correctCount,
      completedAt: item.completedAt,
    });
  }
  return sortLeaderboard(entries);
}

export function createValidatedGameData(input: unknown): PersistedGameData {
  const defaults = createDefaultPersistedGameData();
  if (!isRecord(input) || input.schemaVersion !== PERSISTED_STATE_VERSION) return defaults;
  return {
    schemaVersion: PERSISTED_STATE_VERSION,
    session: normalizeSession(input.session),
    progress: normalizeProgress(input.progress),
    leaderboard: normalizeLeaderboard(input.leaderboard),
    adsRemoved: typeof input.adsRemoved === 'boolean' ? input.adsRemoved : false,
    hapticsEnabled: typeof input.hapticsEnabled === 'boolean' ? input.hapticsEnabled : true,
  };
}

export function parsePersistedGameData(serialized: string | null): PersistedGameData {
  if (serialized === null) return createDefaultPersistedGameData();
  try {
    return createValidatedGameData(JSON.parse(serialized) as unknown);
  } catch {
    return createDefaultPersistedGameData();
  }
}
