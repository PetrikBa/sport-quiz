import { createUniqueId } from '../domain/identifiers.ts';

export type RewardedAdPhase = 'loading' | 'showing';
export type RewardedAdOutcome = 'completed' | 'closed' | 'failed';

export interface RewardedAdDriver {
  load(requestId: string): Promise<boolean>;
  show(requestId: string): Promise<'completed' | 'closed'>;
}

export interface RewardedAdAdapter {
  run(requestId: string, onPhase: (phase: RewardedAdPhase) => void): Promise<RewardedAdOutcome>;
}

export function createRewardedRequestId(): string {
  return createUniqueId('rewarded');
}

export function createRewardedAdAdapter(driver: RewardedAdDriver): RewardedAdAdapter {
  const activeRequestIds = new Set<string>();

  return {
    async run(requestId, onPhase) {
      if (requestId.trim().length === 0 || activeRequestIds.has(requestId)) return 'failed';
      activeRequestIds.add(requestId);
      try {
        onPhase('loading');
        if (!await driver.load(requestId)) return 'failed';
        onPhase('showing');
        const result = await driver.show(requestId);
        return result === 'completed' ? 'completed' : 'closed';
      } catch {
        return 'failed';
      } finally {
        activeRequestIds.delete(requestId);
      }
    },
  };
}

export function createUnavailableRewardedAdDriver(): RewardedAdDriver {
  return {
    async load() { return false; },
    async show() { return 'closed'; },
  };
}
