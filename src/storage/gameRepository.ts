import { expireQuestion, finishRewardedCreditRequest } from '../domain/game.ts';
import type { GameState } from '../domain/gameTypes.ts';
import type { CanonicalLevelKey } from '../domain/question.ts';
import { canonicalQuizKeyId, mergeFiftyFiftyBalances, upsertFiftyFiftyBalance } from '../domain/fiftyFiftyBalances.ts';
import type { FiftyFiftyBalanceRecord } from '../domain/fiftyFiftyBalances.ts';
import type { LeaderboardEntry } from '../domain/leaderboard.ts';
import { LEADERBOARD_LIMIT, sortLeaderboard } from '../domain/leaderboard.ts';
import {
  applyLevelResult,
  calculateProgressRank,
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
    const data = this.load();
    if (data.session?.status === 'question' && session.status === 'question' &&
      (data.session.attemptId !== session.attemptId || canonicalQuizKeyId(data.session.quizKey) !== canonicalQuizKeyId(session.quizKey))) return;
    this.persistSession(data, session);
  }

  beginSession(session: Extract<GameState, { status: 'question' }>): void {
    this.persistSession(this.load(), session);
  }

  saveSessionForAttempt(session: Extract<GameState, { status: 'question' }>, attemptId: string): boolean {
    const data = this.load();
    if (session.attemptId !== attemptId || data.session?.status !== 'question' ||
      data.session.attemptId !== attemptId || canonicalQuizKeyId(data.session.quizKey) !== canonicalQuizKeyId(session.quizKey)) return false;
    this.persistSession(data, session);
    return true;
  }

  mergeFiftyFiftyBalanceRecords(remote: readonly FiftyFiftyBalanceRecord[]): void {
    this.update((data) => {
      let balances = mergeFiftyFiftyBalances(data.fiftyFiftyBalances, remote);
      if (data.session?.status === 'question') {
        balances = upsertFiftyFiftyBalance(balances, {
          quizKey: data.session.quizKey,
          attemptId: data.session.attemptId,
          balance: data.session.fiftyFiftyCredits,
          updatedAt: Date.now(),
        });
      }
      return { ...data, fiftyFiftyBalances: balances };
    });
  }

  loadSession(now: number): GameState | null {
    const session = this.load().session;
    if (!session) return null;
    if (session.status === 'question' && session.pendingRewardedAd && Number.isFinite(now)) {
      return finishRewardedCreditRequest(session, session.pendingRewardedAd.requestId, 'interrupted', now);
    }
    if (session.status === 'question' && Number.isFinite(now) && now >= session.deadline) {
      return expireQuestion(session, now);
    }
    return session;
  }

  clearSession(): void {
    this.update((data) => ({ ...data, session: null }));
  }

  recordAttempt(key: CanonicalLevelKey): void {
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

  private update(updater: (data: PersistedGameData) => PersistedGameData): void {
    this.persist(updater(this.load()));
  }

  private persistSession(data: PersistedGameData, session: Extract<GameState, { status: 'question' }>): void {
    this.persist({
      ...data,
      session,
      fiftyFiftyBalances: upsertFiftyFiftyBalance(data.fiftyFiftyBalances, {
        quizKey: session.quizKey,
        attemptId: session.attemptId,
        balance: session.fiftyFiftyCredits,
        updatedAt: Date.now(),
      }),
    });
  }

  private persist(data: PersistedGameData): void {
    const next = createValidatedGameData(data);
    this.storage.setItem(this.key, JSON.stringify(next));
  }
}
