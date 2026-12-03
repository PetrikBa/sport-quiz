import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ImpactStyle, NotificationType } from '@capacitor/haptics';
import { createHapticsAdapter } from '../src/services/haptics.ts';

describe('haptics adapter', () => {
  it('maps game events to the requested native feedback', async () => {
    const calls = [];
    const driver = {
      impact: async (options) => calls.push(['impact', options]),
      notification: async (options) => calls.push(['notification', options]),
    };
    const adapter = createHapticsAdapter(() => true, driver);

    await adapter.levelStarted();
    await adapter.correctAnswer();
    await adapter.incorrectAnswer();
    await adapter.levelCompleted(true);
    await adapter.levelCompleted(false);

    assert.deepEqual(calls, [
      ['impact', { style: ImpactStyle.Light }],
      ['notification', { type: NotificationType.Success }],
      ['notification', { type: NotificationType.Error }],
      ['notification', { type: NotificationType.Success }],
      ['notification', { type: NotificationType.Warning }],
    ]);
  });

  it('does not call the native driver when the persisted setting is disabled', async () => {
    let calls = 0;
    const adapter = createHapticsAdapter(() => false, {
      impact: async () => { calls += 1; },
      notification: async () => { calls += 1; },
    });

    await adapter.levelStarted();
    await adapter.correctAnswer();
    await adapter.incorrectAnswer();
    await adapter.levelCompleted(true);
    assert.equal(calls, 0);
  });

  it('swallows setting and native plugin failures', async () => {
    const adapter = createHapticsAdapter(() => { throw new Error('storage unavailable'); }, {
      impact: async () => { throw new Error('unsupported platform'); },
      notification: async () => { throw new Error('unsupported platform'); },
    });

    await assert.doesNotReject(adapter.levelStarted());
    await assert.doesNotReject(adapter.correctAnswer());
    await assert.doesNotReject(adapter.incorrectAnswer());
    await assert.doesNotReject(adapter.levelCompleted(false));
  });
});
