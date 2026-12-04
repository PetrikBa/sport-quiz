import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createRewardedAdAdapter, createRewardedRequestId } from '../src/services/rewardedAds.ts';

describe('rewarded ad adapter', () => {
  it('runs load then show and reports the lifecycle for the matching request', async () => {
    const calls = [];
    const adapter = createRewardedAdAdapter({
      async load(requestId) { calls.push(['load', requestId]); return true; },
      async show(requestId) { calls.push(['show', requestId]); return 'completed'; },
    });
    const phases = [];
    const outcome = await adapter.run('reward-1', (phase) => phases.push(phase));
    assert.equal(outcome, 'completed');
    assert.deepEqual(calls, [['load', 'reward-1'], ['show', 'reward-1']]);
    assert.deepEqual(phases, ['loading', 'showing']);
  });

  it('does not show or reward when loading fails or throws', async () => {
    let showCalled = false;
    const loadFailure = createRewardedAdAdapter({
      async load() { return false; },
      async show() { showCalled = true; return 'completed'; },
    });
    assert.equal(await loadFailure.run('load-fail', () => {}), 'failed');
    assert.equal(showCalled, false);

    const thrownFailure = createRewardedAdAdapter({
      async load() { throw new Error('offline'); },
      async show() { return 'completed'; },
    });
    assert.equal(await thrownFailure.run('throw-fail', () => {}), 'failed');
  });

  it('maps a user close or show failure to a non-reward outcome', async () => {
    const closed = createRewardedAdAdapter({
      async load() { return true; },
      async show() { return 'closed'; },
    });
    assert.equal(await closed.run('closed-1', () => {}), 'closed');

    const showFailure = createRewardedAdAdapter({
      async load() { return true; },
      async show() { throw new Error('show failed'); },
    });
    assert.equal(await showFailure.run('show-fail', () => {}), 'failed');
  });

  it('rejects a duplicate in-flight request ID and creates unique request IDs', async () => {
    let finishLoad;
    const adapter = createRewardedAdAdapter({
      load() { return new Promise((resolve) => { finishLoad = resolve; }); },
      async show() { return 'completed'; },
    });
    const first = adapter.run('duplicate-id', () => {});
    const duplicate = await adapter.run('duplicate-id', () => {});
    assert.equal(duplicate, 'failed');
    finishLoad(true);
    assert.equal(await first, 'completed');
    assert.notEqual(createRewardedRequestId(), createRewardedRequestId());
  });
});
