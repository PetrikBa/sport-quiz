import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { getTierProgressRules } from '../src/data/questionCatalog.ts';
import { getUnlockedQuizzes, isTierUnlocked } from '../src/domain/progress.ts';

const manifest = JSON.parse(readFileSync('public/data/manifest.json', 'utf8'));
const rules = getTierProgressRules(manifest);
const tier1 = rules[0];
const tier2 = rules[1];
const tier3 = rules[2];
const tier1Available = [1, 2, 3];
const tier2Available = [1, 2];
const tier3Available = [1];

function passed(tier, quiz) {
  return {
    category_l1: tier.category_l1,
    category_l2: tier.category_l2,
    category_l3: tier.category_l3,
    level: quiz,
    completed: true,
    bestScore: 500,
    bestCorrectCount: 8,
    attempts: 1,
  };
}

describe('tier and quiz unlocking', () => {
  it('opens tier 1 quiz 1 initially and unlocks quizzes sequentially', () => {
    assert.equal(isTierUnlocked(tier1, rules, []), true);
    assert.deepEqual(getUnlockedQuizzes(tier1, rules, [], tier1Available), [1]);
    assert.deepEqual(getUnlockedQuizzes(tier1, rules, [passed(tier1, 1)], tier1Available), [1, 2]);
    assert.deepEqual(getUnlockedQuizzes(tier1, rules, [passed(tier1, 1), passed(tier1, 2)], tier1Available), [1, 2, 3]);
  });

  it('requires three completed quizzes in the preceding tier to unlock the next tier', () => {
    const twoPassed = [passed(tier1, 1), passed(tier1, 2)];
    assert.equal(isTierUnlocked(tier2, rules, twoPassed), false);
    assert.deepEqual(getUnlockedQuizzes(tier2, rules, twoPassed, tier2Available), []);

    const threePassed = [...twoPassed, passed(tier1, 3)];
    assert.equal(isTierUnlocked(tier2, rules, threePassed), true);
    assert.deepEqual(getUnlockedQuizzes(tier2, rules, threePassed, tier2Available), [1]);
    assert.equal(isTierUnlocked(tier3, rules, threePassed), false);
  });

  it('opens tier 3 only after three tier 2 quizzes and reports an empty next slot as unavailable', () => {
    const tier1Progress = [passed(tier1, 1), passed(tier1, 2), passed(tier1, 3)];
    const tier2Progress = [passed(tier2, 1), passed(tier2, 2)];
    assert.equal(isTierUnlocked(tier3, rules, [...tier1Progress, ...tier2Progress]), false);
    const afterThird = [...tier1Progress, ...tier2Progress, passed(tier2, 3)];
    assert.equal(isTierUnlocked(tier3, rules, afterThird), true);
    assert.deepEqual(getUnlockedQuizzes(tier3, rules, afterThird, tier3Available), [1]);

    const afterTier1Quiz3 = [...tier1Progress, passed(tier1, 3)];
    assert.deepEqual(getUnlockedQuizzes(tier1, rules, afterTier1Quiz3, [1, 2, 3]), [1, 2, 3]);
    assert.deepEqual(getUnlockedQuizzes(tier1, rules, afterTier1Quiz3, [1, 2]), [1, 2]);
  });
});
