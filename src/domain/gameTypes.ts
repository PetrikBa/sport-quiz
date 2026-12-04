import type { CanonicalLevelKey, Level, Question } from './question.ts';

export type AnswerOutcome = 'correct' | 'incorrect' | 'timeout';
export type RewardedCreditOutcome = 'completed' | 'closed' | 'failed' | 'interrupted';

export interface AnswerResult {
  outcome: AnswerOutcome;
  selectedOptionIndex: number | null;
  pointsEarned: number;
}

export interface PendingRewardedAd {
  requestId: string;
  phase: 'loading' | 'showing';
  remainingMs: number;
}

export interface LevelSessionData {
  quizKey: CanonicalLevelKey;
  attemptId: string;
  fiftyFiftyCredits: number;
  pendingRewardedAd: PendingRewardedAd | null;
  questions: readonly Question[];
  level: Level;
  questionIndex: number;
  questionStartedAt: number;
  deadline: number;
  durationMs: number;
  fiftyFiftyUsed: boolean;
  eliminatedOptionIndexes: readonly number[];
  score: number;
  correctCount: number;
  completedLevels: readonly Level[];
}

export interface QuestionState extends LevelSessionData {
  status: 'question';
  answerResult: AnswerResult | null;
}

export interface SummaryState extends LevelSessionData {
  status: 'summary';
  passed: boolean;
  nextLevelUnlocked: boolean;
  rank: number;
}

export interface SummaryDisplayState {
  level: Level;
  score: number;
  correctCount: number;
  passed: boolean;
  nextLevelUnlocked: boolean;
  rank: number;
}

export type GameState = QuestionState | SummaryState;

export type StartLevelResult =
  | { status: 'success'; state: QuestionState }
  | {
      status: 'error';
      reason: 'insufficient_questions' | 'question_level_mismatch' | 'quiz_key_mismatch' | 'level_locked' | 'invalid_timestamp' | 'invalid_duration';
      required: number;
      available: number;
    };
