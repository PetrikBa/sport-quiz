import type { GameState } from './gameTypes.ts';
import type { LeaderboardEntry } from './leaderboard.ts';
import type { ProgressEntry } from './progress.ts';

export const PERSISTED_STATE_VERSION = 1;

export interface PersistedGameData {
  schemaVersion: typeof PERSISTED_STATE_VERSION;
  session: GameState | null;
  progress: ProgressEntry[];
  leaderboard: LeaderboardEntry[];
  adsRemoved: boolean;
  hapticsEnabled: boolean;
}

export function createDefaultPersistedGameData(): PersistedGameData {
  return {
    schemaVersion: PERSISTED_STATE_VERSION,
    session: null,
    progress: [],
    leaderboard: [],
    adsRemoved: false,
    hapticsEnabled: true,
  };
}
