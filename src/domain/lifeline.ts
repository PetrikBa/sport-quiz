import type { QuestionState } from './gameTypes.ts';

export function applyFiftyFifty(state: QuestionState): QuestionState {
  if (state.fiftyFiftyUsed || state.answerResult !== null) return state;
  const question = state.questions[state.questionIndex];
  if (!question) return state;

  const eliminatedOptionIndexes = question.options
    .map((_, index) => index)
    .filter((index) => index !== question.correctIndex)
    .slice(0, 2);

  return { ...state, fiftyFiftyUsed: true, eliminatedOptionIndexes };
}
