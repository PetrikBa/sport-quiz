import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mergeFiftyFiftyBalances } from '../src/domain/fiftyFiftyBalances.ts';

const generalQuiz = { category_l1: 'football', category_l2: 'tier_1', category_l3: 'general', level: 1 };
const competitionQuiz = { category_l1: 'football', category_l2: 'tier_2', category_l3: 'champions-league', level: 1 };

describe('per-quiz 50:50 balance merge', () => {
  it('merges the freshest snapshot only for the same quiz and attempt', () => {
    const local = [{ quizKey: generalQuiz, attemptId: 'attempt-a', balance: 0, updatedAt: 100 }];
    const remote = [{ quizKey: generalQuiz, attemptId: 'attempt-a', balance: 2, updatedAt: 200 }];
    assert.deepEqual(mergeFiftyFiftyBalances(local, remote), [remote[0]]);
  });

  it('keeps the local attempt when the remote snapshot belongs to a different attempt', () => {
    const local = [{ quizKey: generalQuiz, attemptId: 'attempt-local', balance: 0, updatedAt: 100 }];
    const remote = [{ quizKey: generalQuiz, attemptId: 'attempt-remote', balance: 20, updatedAt: 500 }];
    assert.deepEqual(mergeFiftyFiftyBalances(local, remote), local);
  });

  it('keeps separate quiz balances and does not add credit values', () => {
    const local = [{ quizKey: generalQuiz, attemptId: 'attempt-a', balance: 1, updatedAt: 100 }];
    const remote = [{ quizKey: competitionQuiz, attemptId: 'attempt-b', balance: 3, updatedAt: 150 }];
    const merged = mergeFiftyFiftyBalances(local, remote);
    assert.equal(merged.length, 2);
    assert.deepEqual(merged.map((entry) => entry.balance).sort(), [1, 3]);
  });
});
