import type { GameState } from './gameTypes.ts';
import { validateQuestionDataset } from './questionValidation.ts';
import type { CanonicalLevelKey, Level } from './question.ts';
import type { LeaderboardEntry } from './leaderboard.ts';
import { sortLeaderboard } from './leaderboard.ts';
import type { ProgressEntry } from './progress.ts';
import { createDefaultPersistedGameData, PERSISTED_STATE_VERSION } from './persistenceTypes.ts';
import type { PersistedGameData } from './persistenceTypes.ts';
import { LEVEL_PASS_THRESHOLD } from './scoring.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isCanonicalPath(value: Record<string, unknown>): boolean {
  return isNonEmptyString(value.category_l1) &&
    isNonEmptyString(value.category_l2) &&
    isNonEmptyString(value.category_l3);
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
  if (validatedQuestions.status !== 'success' || !isLevel(value.level)) return false;
  const firstQuestion = validatedQuestions.questions[0];
  if (!firstQuestion || firstQuestion.level !== value.level) return false;
  if (!validatedQuestions.questions.every((question) =>
    question.level === value.level &&
    question.category_l1 === firstQuestion.category_l1 &&
    question.category_l2 === firstQuestion.category_l2 &&
    question.category_l3 === firstQuestion.category_l3)) return false;
  if (!Number.isInteger(value.questionIndex) || typeof value.questionIndex !== 'number' || value.questionIndex < 0 || value.questionIndex > 9) return false;
  if (!isFiniteTimestamp(value.questionStartedAt) || !isFiniteTimestamp(value.deadline)) return false;
  if (value.deadline < value.questionStartedAt || !isFiniteTimestamp(value.durationMs) || value.durationMs <= 0) return false;
  if (!isNonNegativeInteger(value.score) || !isNonNegativeInteger(value.correctCount)) return false;
  if (value.correctCount > value.questionIndex + (value.status === 'feedback' ? 1 : 0)) return false;
  if (typeof value.fiftyFiftyUsed !== 'boolean' || !Array.isArray(value.eliminatedOptionIndexes)) return false;
  if (!value.eliminatedOptionIndexes.every((index) => Number.isInteger(index) && typeof index === 'number')) return false;
  if (value.eliminatedOptionIndexes.length > 2 || new Set(value.eliminatedOptionIndexes).size !== value.eliminatedOptionIndexes.length) return false;
  const currentQuestion = validatedQuestions.questions[value.questionIndex];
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
    if (!isRecord(item) || !isCanonicalPath(item) || !isLevel(item.level)) continue;
    if (typeof item.completed !== 'boolean' || !isNonNegativeInteger(item.bestScore) ||
      !isNonNegativeInteger(item.bestCorrectCount) || item.bestCorrectCount > 10 || !isNonNegativeInteger(item.attempts)) continue;
    const completed = item.bestCorrectCount >= LEVEL_PASS_THRESHOLD;
    const key = JSON.stringify([item.category_l1, item.category_l2, item.category_l3, item.level]);
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      category_l1: item.category_l1 as string,
      category_l2: item.category_l2 as string,
      category_l3: item.category_l3 as string,
      level: item.level,
      completed,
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
    if (!isRecord(item) || !isCanonicalPath(item) || !isLevel(item.level)) continue;
    if (!isNonNegativeInteger(item.score) || !isNonNegativeInteger(item.correctCount) || item.correctCount > 10 || !isFiniteTimestamp(item.completedAt)) continue;
    entries.push({
      category_l1: item.category_l1 as string,
      category_l2: item.category_l2 as string,
      category_l3: item.category_l3 as string,
      level: item.level,
      score: item.score,
      correctCount: item.correctCount,
      completedAt: item.completedAt,
    });
  }
  return sortLeaderboard(entries);
}

function legacyCanonicalKey(category: string, subcategory: string, level: Level): CanonicalLevelKey {
  switch (subcategory) {
    case 'europe':
      return { category_l1: category, category_l2: 'europe', category_l3: 'current-league', level };
    case 'usa':
      return { category_l1: category, category_l2: 'usa', category_l3: 'league', level };
    case 'south-america':
      return { category_l1: category, category_l2: 'south-america', category_l3: 'league', level };
    case '2010-2020':
      return { category_l1: category, category_l2: 'global', category_l3: '2010-2020', level };
    default:
      return { category_l1: category, category_l2: 'global', category_l3: 'current', level };
  }
}

function migrateLegacyQuestion(value: unknown): unknown {
  if (!isRecord(value) || !isNonEmptyString(value.category) || !isNonEmptyString(value.subcategory) || !isLevel(value.level)) return value;
  const { category, subcategory, ...rest } = value;
  return { ...rest, ...legacyCanonicalKey(category, subcategory, value.level) };
}

function migrateLegacySession(value: unknown): unknown {
  if (!isRecord(value) || !Array.isArray(value.questions)) return value;
  return { ...value, questions: value.questions.map(migrateLegacyQuestion) };
}

function migrateLegacyProgress(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value.map((item: unknown) => {
    if (!isRecord(item) || !isNonEmptyString(item.category) || !isNonEmptyString(item.subcategory) || !isLevel(item.level)) return item;
    const { category, subcategory, ...rest } = item;
    return { ...rest, ...legacyCanonicalKey(category, subcategory, item.level) };
  });
}

function migrateLegacyLeaderboard(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value.map((item: unknown) => {
    if (!isRecord(item) || !isNonEmptyString(item.category) || !isNonEmptyString(item.subcategory) || !isLevel(item.level)) return item;
    const { category, subcategory, ...rest } = item;
    return { ...rest, ...legacyCanonicalKey(category, subcategory, item.level) };
  });
}

function migrateVersionOne(input: Record<string, unknown>): unknown {
  return {
    ...input,
    schemaVersion: PERSISTED_STATE_VERSION,
    session: migrateLegacySession(input.session),
    progress: migrateLegacyProgress(input.progress),
    leaderboard: migrateLegacyLeaderboard(input.leaderboard),
  };
}

export function createValidatedGameData(input: unknown): PersistedGameData {
  const defaults = createDefaultPersistedGameData();
  if (!isRecord(input)) return defaults;
  if (input.schemaVersion === 1) return createValidatedGameData(migrateVersionOne(input));
  if (input.schemaVersion !== PERSISTED_STATE_VERSION) return defaults;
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
