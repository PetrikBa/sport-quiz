import { expireQuestion } from '../domain/game.ts';
import type { GameState } from '../domain/gameTypes.ts';
import type { Category, Level, Subcategory } from '../domain/question.ts';
import type { LeaderboardEntry } from '../domain/leaderboard.ts';
import { LEADERBOARD_LIMIT, sortLeaderboard } from '../domain/leaderboard.ts';
import {
  applyLevelResult,
  calculateProgressRank,
  getUnlockedLevels,
  incrementAttempt,
} from '../domain/progress.ts';
import type { LevelResultRecord } from '../domain/progress.ts';
import type { PersistedGameData } from '../domain/persistenceTypes.ts';
import { createValidatedGameData, parsePersistedGameData } from '../domain/persistenceValidation.ts';
import type { StorageAdapter } from './storageAdapter.ts';

export const GAME_STORAGE_KEY = 'sport-quiz:state';

export class GameRepository {
  private readonly storage: StorageAdapter;
  private readonly key: string;

  constructor(storage: StorageAdapter, key = GAME_STORAGE_KEY) {
    this.storage = storage;
    this.key = key;
  }

  load(): PersistedGameData {
    return parsePersistedGameData(this.storage.getItem(this.key));
  }

  saveSession(session: GameState): void {
    if (session.status === 'summary') {
      this.clearSession();
      return;
    }
    this.update((data) => ({ ...data, session }));
  }

  loadSession(now: number): GameState | null {
    const session = this.load().session;
    if (!session) return null;
    if (session.status === 'question' && Number.isFinite(now) && now >= session.deadline) {
      return expireQuestion(session, now);
    }
    return session;
  }

  clearSession(): void {
    this.update((data) => ({ ...data, session: null }));
  }

  recordAttempt(key: { category: Category; subcategory: Subcategory; level: Level }): void {
    this.update((data) => ({ ...data, progress: incrementAttempt(data.progress, key) }));
  }

  recordLevelResult(result: LevelResultRecord, completedAt: number): void {
    if (!Number.isSafeInteger(result.score) || result.score < 0 ||
      !Number.isInteger(result.correctCount) || result.correctCount < 0 || result.correctCount > 10 ||
      !Number.isFinite(completedAt) || completedAt < 0) return;
    const entry: LeaderboardEntry = { ...result, completedAt };
    this.update((data) => ({
      ...data,
      session: null,
      progress: applyLevelResult(data.progress, result),
      leaderboard: sortLeaderboard([...data.leaderboard, entry]).slice(0, LEADERBOARD_LIMIT),
    }));
  }

  setAdsRemoved(adsRemoved: boolean): void {
    this.update((data) => ({ ...data, adsRemoved }));
  }

  getAdsRemoved(): boolean {
    return this.load().adsRemoved;
  }

  setHapticsEnabled(hapticsEnabled: boolean): void {
    this.update((data) => ({ ...data, hapticsEnabled }));
  }

  getHapticsEnabled(): boolean {
    return this.load().hapticsEnabled;
  }

  getRank(): number {
    return calculateProgressRank(this.load().progress);
  }

  getUnlockedLevels(category: Category, subcategory: Subcategory): Level[] {
    return getUnlockedLevels(category, subcategory, this.load().progress);
  }

  private update(updater: (data: PersistedGameData) => PersistedGameData): void {
    const next = createValidatedGameData(updater(this.load()));
    this.storage.setItem(this.key, JSON.stringify(next));
  }
}
