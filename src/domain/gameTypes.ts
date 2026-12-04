import type { Level, Question } from './question.ts';

export type AnswerOutcome = 'correct' | 'incorrect' | 'timeout';

export interface LevelSessionData {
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
}

export interface FeedbackState extends LevelSessionData {
  status: 'feedback';
  outcome: AnswerOutcome;
  selectedOptionIndex: number | null;
  pointsEarned: number;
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

export type GameState = QuestionState | FeedbackState | SummaryState;

export type StartLevelResult =
  | { status: 'success'; state: QuestionState }
  | {
      status: 'error';
      reason: 'insufficient_questions' | 'question_level_mismatch' | 'level_locked' | 'invalid_timestamp' | 'invalid_duration';
      required: number;
      available: number;
    };
