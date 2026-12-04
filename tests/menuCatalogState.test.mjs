import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { buildMenuTierViewStates, SPORT_OPTIONS } from '../src/components/menuCatalogState.ts';
import { applyLevelResult } from '../src/domain/progress.ts';

const manifest = JSON.parse(readFileSync('public/data/manifest.json', 'utf8'));

function passedQuiz(tier, level, correctCount = 8) {
  return {
    category_l1: tier.category_l1,
    category_l2: tier.category_l2,
    category_l3: tier.category_l3,
    level,
    score: 420,
    correctCount,
  };
}

describe('menu catalog UI state', () => {
  it('marks Football active and other sports as disabled Coming soon', () => {
    assert.deepEqual(SPORT_OPTIONS.map(({ id, state, disabled }) => [id, state, disabled]), [
      ['football', 'active', false],
      ['hockey', 'coming-soon', true],
      ['tennis', 'coming-soon', true],
      ['basketball', 'coming-soon', true],
    ]);
  });

  it('shows ten quiz slots with locked states and Coming soon for unpopulated slots', () => {
    const [tier1, tier2, tier3] = buildMenuTierViewStates(manifest, []);

    assert.equal(tier1.unlocked, true);
    assert.equal(tier1.quizzes.length, 10);
    assert.equal(tier1.quizzes[0].state, 'unlocked');
    assert.equal(tier1.quizzes[0].canStart, true);
    assert.equal(tier1.quizzes[1].state, 'locked');
    assert.equal(tier1.quizzes[1].canStart, false);
    assert.equal(tier1.quizzes[3].state, 'coming-soon');
    assert.equal(tier1.quizzes[3].available, false);
    assert.equal(tier1.quizzes[3].canStart, false);

    assert.equal(tier2.unlocked, false);
    assert.equal(tier2.unlockCompletedCount, 0);
    assert.equal(tier2.unlockRequiredCount, 3);
    assert.equal(tier2.quizzes[0].state, 'locked');
    assert.equal(tier2.quizzes.length, 10);

    assert.equal(tier3.unlocked, false);
    assert.equal(tier3.unlockCompletedCount, 0);
    assert.equal(tier3.quizzes[0].state, 'locked');
    assert.equal(tier3.quizzes[1].state, 'coming-soon');
  });

  it('unlocks the next available quiz only after at least 8 correct answers', () => {
    const tier1 = manifest.tiers[0];
    const afterSeven = applyLevelResult([], passedQuiz(tier1, 1, 7));
    assert.equal(buildMenuTierViewStates(manifest, afterSeven)[0].quizzes[1].state, 'locked');

    const afterEight = applyLevelResult([], passedQuiz(tier1, 1, 8));
    const tier1State = buildMenuTierViewStates(manifest, afterEight)[0];
    assert.equal(tier1State.quizzes[0].state, 'completed');
    assert.equal(tier1State.quizzes[1].state, 'unlocked');
  });

  it('updates the next-tier counter and opens its first quiz after three passed quizzes', () => {
    const tier1 = manifest.tiers[0];
    const twoPassed = [1, 2].reduce((state, level) => applyLevelResult(state, passedQuiz(tier1, level)), []);
    const beforeUnlock = buildMenuTierViewStates(manifest, twoPassed)[1];
    assert.equal(beforeUnlock.unlocked, false);
    assert.equal(beforeUnlock.unlockCompletedCount, 2);
    assert.equal(beforeUnlock.unlockRequiredCount, 3);
    assert.equal(beforeUnlock.quizzes[0].state, 'locked');
    assert.equal(beforeUnlock.quizzes[0].canStart, false);

    const threePassed = applyLevelResult(twoPassed, passedQuiz(tier1, 3));
    const afterUnlock = buildMenuTierViewStates(manifest, threePassed)[1];
    assert.equal(afterUnlock.unlocked, true);
    assert.equal(afterUnlock.unlockCompletedCount, 3);
    assert.equal(afterUnlock.quizzes[0].state, 'unlocked');
    assert.equal(afterUnlock.quizzes[0].canStart, true);
    assert.equal(afterUnlock.quizzes[1].state, 'locked');
  });
});
