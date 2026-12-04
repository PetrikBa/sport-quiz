import type { CanonicalLevelKey, Level, Question } from './question.ts';
import type { GameState, QuestionState, StartLevelResult, SummaryState } from './gameTypes.ts';
import type { PendingRewardedAd, RewardedCreditOutcome } from './gameTypes.ts';
import { applyFiftyFifty } from './lifeline.ts';
import { createAttemptId } from './identifiers.ts';
import {
  calculateAnswerPoints,
  calculateRank,
  getNextLevel,
  hasPassedLevel,
  isLevelUnlocked,
  QUESTIONS_PER_LEVEL,
} from './scoring.ts';
import { DEFAULT_QUESTION_DURATION_MS, getRemainingTimeMs } from './timer.ts';
import { shuffleArray } from './shuffle.ts';
import type { RandomSource } from './shuffle.ts';

export function startLevel(
  questions: readonly Question[],
  level: Level,
  now: number,
  completedLevels: readonly Level[] = [],
  durationMs = DEFAULT_QUESTION_DURATION_MS,
  random: RandomSource = Math.random,
  attemptId = createAttemptId(),
): StartLevelResult {
  if (!Number.isFinite(now)) {
    return { status: 'error', reason: 'invalid_timestamp', required: QUESTIONS_PER_LEVEL, available: questions.length };
  }
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    return { status: 'error', reason: 'invalid_duration', required: QUESTIONS_PER_LEVEL, available: questions.length };
  }
  if (questions.length < QUESTIONS_PER_LEVEL) {
    return { status: 'error', reason: 'insufficient_questions', required: QUESTIONS_PER_LEVEL, available: questions.length };
  }
  const levelQuestions = questions.slice(0, QUESTIONS_PER_LEVEL);
  if (levelQuestions.some((question) => question.level !== level)) {
    return { status: 'error', reason: 'question_level_mismatch', required: QUESTIONS_PER_LEVEL, available: questions.length };
  }
  const firstQuestion = levelQuestions[0];
  if (!firstQuestion || levelQuestions.some((question) =>
    question.category_l1 !== firstQuestion.category_l1 ||
    question.category_l2 !== firstQuestion.category_l2 ||
    question.category_l3 !== firstQuestion.category_l3)) {
    return { status: 'error', reason: 'quiz_key_mismatch', required: QUESTIONS_PER_LEVEL, available: questions.length };
  }
  if (!isLevelUnlocked(level, completedLevels)) {
    return { status: 'error', reason: 'level_locked', required: QUESTIONS_PER_LEVEL, available: questions.length };
  }

  const shuffledQuestions = shuffleArray(levelQuestions, random).map((question) => {
    if (question.shuffleOptions === false) return { ...question, options: [...question.options] };
    const optionsWithOriginalIndexes = question.options.map((option, index) => ({ option, index }));
    const shuffledOptions = shuffleArray(optionsWithOriginalIndexes, random);
    return {
      ...question,
      options: shuffledOptions.map(({ option }) => option),
      correctIndex: shuffledOptions.findIndex(({ index }) => index === question.correctIndex),
    };
  });

  const state: QuestionState = {
    status: 'question',
    answerResult: null,
    quizKey: quizKeyForQuestion(firstQuestion),
    attemptId,
    fiftyFiftyCredits: 1,
    pendingRewardedAd: null,
    questions: shuffledQuestions,
    level,
    questionIndex: 0,
    questionStartedAt: now,
    deadline: now + durationMs,
    durationMs,
    fiftyFiftyUsed: false,
    eliminatedOptionIndexes: [],
    score: 0,
    correctCount: 0,
    completedLevels: [...new Set(completedLevels)],
  };
  return { status: 'success', state };
}

export function activateFiftyFifty(state: GameState, now: number): GameState {
  if (state.status !== 'question' || state.answerResult !== null || state.pendingRewardedAd !== null ||
    state.fiftyFiftyCredits < 1 || !Number.isFinite(now) || now >= state.deadline) return state;
  const activated = applyFiftyFifty(state);
  return activated === state ? state : { ...activated, fiftyFiftyCredits: state.fiftyFiftyCredits - 1 };
}

export function submitAnswer(state: GameState, selectedOptionIndex: number, now: number): GameState {
  if (state.status !== 'question' || state.answerResult !== null || state.pendingRewardedAd !== null) return state;
  if (!Number.isFinite(now)) return state;
  if (now >= state.deadline) return expireQuestion(state, now);
  const question = state.questions[state.questionIndex];
  if (!question || !Number.isInteger(selectedOptionIndex) || selectedOptionIndex < 0 || selectedOptionIndex >= question.options.length) {
    return state;
  }
  if (state.eliminatedOptionIndexes.includes(selectedOptionIndex)) return state;

  const isCorrect = selectedOptionIndex === question.correctIndex;
  const outcome = isCorrect ? 'correct' : 'incorrect';
  const pointsEarned = calculateAnswerPoints(isCorrect, getRemainingTimeMs(state.deadline, now));

  const answered: QuestionState = {
    ...state,
    answerResult: { outcome, selectedOptionIndex, pointsEarned },
    score: state.score + pointsEarned,
    correctCount: state.correctCount + (isCorrect ? 1 : 0),
  };
  return answered;
}

export function expireQuestion(state: GameState, now: number): GameState {
  if (state.status !== 'question' || state.answerResult !== null || state.pendingRewardedAd !== null || !Number.isFinite(now) || now < state.deadline) return state;
  const answered: QuestionState = {
    ...state,
    answerResult: { outcome: 'timeout', selectedOptionIndex: null, pointsEarned: 0 },
  };
  return answered;
}

export function advanceAfterAnswer(state: GameState, now: number): GameState {
  if (state.status !== 'question' || state.answerResult === null || state.pendingRewardedAd !== null) return state;
  if (state.questionIndex === QUESTIONS_PER_LEVEL - 1) return createSummary(state);
  if (!Number.isFinite(now)) return state;

  const nextIndex = state.questionIndex + 1;
  const questionState: QuestionState = {
    status: 'question',
    answerResult: null,
    quizKey: state.quizKey,
    attemptId: state.attemptId,
    fiftyFiftyCredits: state.fiftyFiftyCredits,
    pendingRewardedAd: null,
    questions: state.questions,
    level: state.level,
    questionIndex: nextIndex,
    questionStartedAt: now,
    deadline: now + state.durationMs,
    durationMs: state.durationMs,
    fiftyFiftyUsed: false,
    eliminatedOptionIndexes: [],
    score: state.score,
    correctCount: state.correctCount,
    completedLevels: state.completedLevels,
  };
  return questionState;
}

export function beginRewardedCreditRequest(state: QuestionState, requestId: string, now: number): QuestionState {
  if (state.answerResult !== null || state.pendingRewardedAd !== null ||
    state.fiftyFiftyCredits !== 0 || requestId.trim().length === 0 || !Number.isFinite(now)) return state;
  const remainingMs = getRemainingTimeMs(state.deadline, now);
  if (remainingMs <= 0) return state;
  return { ...state, pendingRewardedAd: { requestId, phase: 'loading', remainingMs } };
}

export function setRewardedCreditPhase(state: QuestionState, requestId: string, phase: PendingRewardedAd['phase']): QuestionState {
  if (state.pendingRewardedAd?.requestId !== requestId || state.pendingRewardedAd.phase === phase) return state;
  if (phase === 'loading' && state.pendingRewardedAd.phase !== 'loading') return state;
  return { ...state, pendingRewardedAd: { ...state.pendingRewardedAd, phase } };
}

export function finishRewardedCreditRequest(
  state: QuestionState,
  requestId: string,
  outcome: RewardedCreditOutcome,
  now: number,
): QuestionState {
  if (state.pendingRewardedAd?.requestId !== requestId || !Number.isFinite(now)) return state;
  const pending = state.pendingRewardedAd;
  const rewarded = outcome === 'completed';
  return {
    ...state,
    questionStartedAt: now,
    deadline: now + pending.remainingMs,
    fiftyFiftyCredits: state.fiftyFiftyCredits + (rewarded ? 1 : 0),
    pendingRewardedAd: null,
  };
}

export function quizKeyForQuestion(question: Question): CanonicalLevelKey {
  return {
    category_l1: question.category_l1,
    category_l2: question.category_l2,
    category_l3: question.category_l3,
    level: question.level,
  };
}

function createSummary(state: QuestionState): SummaryState {
  const passed = hasPassedLevel(state.correctCount);
  const completedLevels = passed
    ? [...new Set([...state.completedLevels, state.level])]
    : state.completedLevels;
  const nextLevel = getNextLevel(state.level);
  return {
    status: 'summary',
    quizKey: state.quizKey,
    attemptId: state.attemptId,
    fiftyFiftyCredits: state.fiftyFiftyCredits,
    pendingRewardedAd: null,
    questions: state.questions,
    level: state.level,
    questionIndex: state.questionIndex,
    questionStartedAt: state.questionStartedAt,
    deadline: state.deadline,
    durationMs: state.durationMs,
    fiftyFiftyUsed: state.fiftyFiftyUsed,
    eliminatedOptionIndexes: state.eliminatedOptionIndexes,
    score: state.score,
    correctCount: state.correctCount,
    completedLevels,
    passed,
    nextLevelUnlocked: nextLevel !== null && isLevelUnlocked(nextLevel, completedLevels),
    rank: calculateRank(completedLevels),
  };
}
