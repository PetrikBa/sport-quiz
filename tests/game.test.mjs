import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  activateFiftyFifty,
  advanceAfterAnswer,
  beginRewardedCreditRequest,
  expireQuestion,
  finishRewardedCreditRequest,
  setRewardedCreditPhase,
  startLevel,
  submitAnswer,
} from '../src/domain/game.ts';
import { calculateRank, getNextLevel, isLevelUnlocked } from '../src/domain/scoring.ts';
import { shuffleArray } from '../src/domain/shuffle.ts';
import { getRemainingSeconds } from '../src/domain/timer.ts';

function makeQuestions(count = 10) {
  return Array.from({ length: count }, (_, index) => ({
    id: `q-${index}`,
    category_l1: 'football',
    category_l2: 'europe',
    category_l3: 'current-league',
    level: 1,
    question: `Question ${index}`,
    options: ['Correct', 'Wrong 1', 'Wrong 2', 'Wrong 3'],
    correctIndex: 0,
  }));
}

function start(questions = makeQuestions(), random = () => 0.999999) {
  const result = startLevel(questions, 1, 1_000, [], 20_000, random);
  assert.equal(result.status, 'success');
  if (result.status !== 'success') throw new Error('Expected level start to succeed');
  return result.state;
}

describe('level session state machine', () => {
  it('requires ten questions and prevents starting a locked level', () => {
    assert.equal(startLevel(makeQuestions(9), 1, 0).status, 'error');
    const locked = startLevel(makeQuestions().map((question) => ({ ...question, level: 2 })), 2, 0);
    assert.equal(locked.status, 'error');
    if (locked.status === 'error') assert.equal(locked.reason, 'level_locked');
  });

  it('shuffles questions and options while keeping the correct answer and 50:50 indexes aligned', () => {
    const questions = makeQuestions();
    const state = start(questions, () => 0);
    assert.equal(state.questions[0].id, 'q-1');
    assert.deepEqual(state.questions[0].options, ['Wrong 1', 'Wrong 2', 'Wrong 3', 'Correct']);
    assert.equal(state.questions[0].correctIndex, 3);
    assert.equal(questions[0].correctIndex, 0);

    const helped = activateFiftyFifty(state, 2_000);
    assert.deepEqual(helped.eliminatedOptionIndexes, [0, 1]);
    assert.equal(helped.fiftyFiftyCredits, 0);
    const answered = submitAnswer(helped, 3, 2_000);
    assert.equal(answered.status, 'question');
    if (answered.status === 'question') assert.equal(answered.answerResult?.outcome, 'correct');
  });

  it('starts each canonical quiz attempt with one isolated credit and a fresh attempt id', () => {
    const first = start();
    const replay = start();
    assert.deepEqual(first.quizKey, {
      category_l1: 'football', category_l2: 'europe', category_l3: 'current-league', level: 1,
    });
    assert.equal(first.fiftyFiftyCredits, 1);
    assert.notEqual(first.attemptId, replay.attemptId);
  });

  it('preserves options and correctIndex when shuffleOptions is false', () => {
    const questions = makeQuestions();
    questions[0].shuffleOptions = false;
    const state = start(questions, () => 0);
    const preserved = state.questions.find((question) => question.id === 'q-0');
    assert.ok(preserved);
    assert.deepEqual(preserved.options, ['Correct', 'Wrong 1', 'Wrong 2', 'Wrong 3']);
    assert.equal(preserved.correctIndex, 0);
    assert.deepEqual(state.questions[0].options, ['Wrong 1', 'Wrong 2', 'Wrong 3', 'Correct']);
    assert.equal(state.questions[0].correctIndex, 3);
  });

  it('keeps shuffled arrays as permutations for boundary random values', () => {
    const cases = [
      { name: 'zero', sample: 0, expected: [1, 2, 3, 0] },
      { name: 'near one', sample: 0.999999999, expected: [0, 1, 2, 3] },
      { name: 'one', sample: 1, expected: [0, 1, 2, 3] },
      { name: 'negative', sample: -1, expected: [1, 2, 3, 0] },
      { name: 'above one', sample: 2, expected: [0, 1, 2, 3] },
      { name: 'NaN', sample: Number.NaN, expected: [0, 3, 1, 2] },
      { name: 'infinity', sample: Number.POSITIVE_INFINITY, expected: [0, 3, 1, 2] },
    ];

    for (const { name, sample, expected } of cases) {
      const input = [0, 1, 2, 3];
      const shuffled = shuffleArray(input, () => sample);
      assert.deepEqual(shuffled, expected, name);
      assert.deepEqual([...shuffled].sort(), input, `${name} keeps every item exactly once`);
      assert.deepEqual(input, [0, 1, 2, 3], `${name} does not mutate the input`);
    }
  });

  it('locks a selected answer against double submission and advances once', () => {
    const answered = submitAnswer(start(), 0, 2_000);
    assert.equal(answered.status, 'question');
    assert.equal(submitAnswer(answered, 1, 2_000), answered);
    const next = advanceAfterAnswer(answered, 3_000);
    assert.equal(next.status, 'question');
    if (next.status === 'question') {
      assert.equal(next.questionIndex, 1);
      assert.equal(next.fiftyFiftyUsed, false);
      assert.equal(next.deadline, 23_000);
    }
  });

  it('keeps timeout result in the question state with no points', () => {
    const timedOut = expireQuestion(start(), 21_000);
    assert.equal(timedOut.status, 'question');
    if (timedOut.status === 'question') {
      assert.equal(timedOut.answerResult?.outcome, 'timeout');
      assert.equal(timedOut.answerResult?.pointsEarned, 0);
      assert.equal(timedOut.answerResult?.selectedOptionIndex, null);
    }
  });

  it('applies the 50:50 lifeline once without changing the correct option', () => {
    const questionState = start();
    const helped = activateFiftyFifty(questionState, 2_000);
    assert.deepEqual(helped.eliminatedOptionIndexes, [1, 2]);
    assert.equal(helped.questions[0].correctIndex, 0);
    assert.equal(activateFiftyFifty(helped, 3_000), helped);
    assert.equal(submitAnswer(helped, 1, 2_000), helped);
    assert.equal(helped.fiftyFiftyCredits, 0);
  });

  it('pauses the exact question time during rewarded loading and playback, and deduplicates completion', () => {
    const initial = start();
    const spent = activateFiftyFifty(initial, 2_000);
    assert.equal(beginRewardedCreditRequest(initial, 'req-1', 2_000), initial);

    const pending = beginRewardedCreditRequest(spent, 'req-1', 6_000);
    assert.equal(pending.pendingRewardedAd?.remainingMs, 15_000);
    assert.equal(pending.pendingRewardedAd?.phase, 'loading');
    assert.equal(pending.deadline, spent.deadline);
    assert.equal(submitAnswer(pending, 0, 90_000), pending);
    assert.equal(expireQuestion(pending, 90_000), pending);

    const showing = setRewardedCreditPhase(pending, 'req-1', 'showing');
    const resumed = finishRewardedCreditRequest(showing, 'req-1', 'completed', 50_000);
    assert.equal(resumed.pendingRewardedAd, null);
    assert.equal(resumed.fiftyFiftyCredits, 1);
    assert.equal(resumed.questionStartedAt, 50_000);
    assert.equal(resumed.deadline, 65_000);
    assert.equal(finishRewardedCreditRequest(resumed, 'req-1', 'completed', 60_000), resumed);

    const answered = submitAnswer(resumed, 0, 51_000);
    const nextQuestion = advanceAfterAnswer(answered, 52_000);
    assert.equal(nextQuestion.status, 'question');
    if (nextQuestion.status === 'question') {
      assert.equal(nextQuestion.fiftyFiftyCredits, 1);
      assert.equal(activateFiftyFifty(nextQuestion, 53_000).fiftyFiftyCredits, 0);
    }
  });

  it('does not award a credit for a closed or failed rewarded request', () => {
    const spent = activateFiftyFifty(start(), 2_000);
    for (const outcome of ['closed', 'failed', 'interrupted']) {
      const pending = beginRewardedCreditRequest(spent, `req-${outcome}`, 6_000);
      const resumed = finishRewardedCreditRequest(pending, `req-${outcome}`, outcome, 40_000);
      assert.equal(resumed.fiftyFiftyCredits, 0, outcome);
      assert.equal(resumed.deadline, 55_000, outcome);
      assert.equal(resumed.pendingRewardedAd, null, outcome);
    }
  });

  it('summarizes pass status, rank, and next-level unlock after ten answers', () => {
    let state = start();
    for (let index = 0; index < 10; index += 1) {
      state = submitAnswer(state, index < 8 ? 0 : 1, state.deadline - 1_000);
      state = advanceAfterAnswer(state, state.deadline);
    }
    assert.equal(state.status, 'summary');
    if (state.status === 'summary') {
      assert.equal(state.correctCount, 8);
      assert.equal(state.passed, true);
      assert.equal(state.nextLevelUnlocked, true);
      assert.equal(state.rank, 2);
    }
  });
});

describe('timer and progression helpers', () => {
  it('derives remaining seconds from absolute deadline', () => {
    assert.equal(getRemainingSeconds(15_000, 10_100), 5);
    assert.equal(getRemainingSeconds(15_000, 15_000), 0);
  });

  it('unlocks only the next sequential level and counts unique completed levels for rank', () => {
    assert.equal(isLevelUnlocked(1, []), true);
    assert.equal(isLevelUnlocked(3, [1]), false);
    assert.equal(isLevelUnlocked(2, [1]), true);
    assert.equal(getNextLevel(10), null);
    assert.equal(calculateRank([1, 1, 2]), 3);
  });
});
