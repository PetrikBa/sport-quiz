import type { GameState } from './gameTypes.ts';
import type { LeaderboardEntry } from './leaderboard.ts';
import type { ProgressEntry } from './progress.ts';
import type { FiftyFiftyBalanceRecord } from './fiftyFiftyBalances.ts';

export const PERSISTED_STATE_VERSION = 3;

export interface PersistedGameData {
  schemaVersion: typeof PERSISTED_STATE_VERSION;
  session: GameState | null;
  fiftyFiftyBalances: FiftyFiftyBalanceRecord[];
  progress: ProgressEntry[];
  leaderboard: LeaderboardEntry[];
  adsRemoved: boolean;
  hapticsEnabled: boolean;
}

export function createDefaultPersistedGameData(): PersistedGameData {
  return {
    schemaVersion: PERSISTED_STATE_VERSION,
    session: null,
    fiftyFiftyBalances: [],
    progress: [],
    leaderboard: [],
    adsRemoved: false,
    hapticsEnabled: true,
  };
}
