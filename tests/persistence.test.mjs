import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { startLevel, submitAnswer } from '../src/domain/game.ts';
import { createDefaultPersistedGameData } from '../src/domain/persistenceTypes.ts';
import { parsePersistedGameData } from '../src/domain/persistenceValidation.ts';
import { GameRepository } from '../src/storage/gameRepository.ts';
import { FallbackStorageAdapter, MemoryStorageAdapter } from '../src/storage/storageAdapter.ts';

function makeQuestions() {
  return Array.from({ length: 10 }, (_, index) => ({
    id: `persist-q-${index}`,
    category: 'football',
    subcategory: 'europe',
    level: 1,
    question: `Question ${index}`,
    options: ['Correct', 'Wrong 1', 'Wrong 2', 'Wrong 3'],
    correctIndex: 0,
  }));
}

function makeQuestionState() {
  const started = startLevel(makeQuestions(), 1, 1_000);
  assert.equal(started.status, 'success');
  if (started.status !== 'success') throw new Error('Expected level to start');
  return started.state;
}

describe('persisted data validation', () => {
  it('uses defaults for absent or malformed JSON', () => {
    assert.deepEqual(parsePersistedGameData(null), createDefaultPersistedGameData());
    assert.deepEqual(parsePersistedGameData('{broken'), createDefaultPersistedGameData());
  });

  it('defaults the haptics preference on when loading older persisted data', () => {
    const olderData = { ...createDefaultPersistedGameData() };
    delete olderData.hapticsEnabled;
    assert.equal(parsePersistedGameData(JSON.stringify(olderData)).hapticsEnabled, true);
  });

  it('falls back safely from wrong versions, negative values, and invalid field types', () => {
    const invalid = {
      ...createDefaultPersistedGameData(),
      schemaVersion: 999,
      adsRemoved: 'true',
      progress: [{ category: 'football', subcategory: 'europe', level: 1, completed: true, bestScore: -5, bestCorrectCount: -1, attempts: -1 }],
      leaderboard: [{ category: 'football', subcategory: 'europe', level: 1, score: -3, correctCount: 30, completedAt: NaN }],
    };
    assert.deepEqual(parsePersistedGameData(JSON.stringify(invalid)), createDefaultPersistedGameData());

    const partial = { ...createDefaultPersistedGameData(), adsRemoved: 'yes', progress: 'broken' };
    const recovered = parsePersistedGameData(JSON.stringify(partial));
    assert.equal(recovered.adsRemoved, false);
    assert.deepEqual(recovered.progress, []);
  });

  it('preserves a valid running session and absolute question timestamps', () => {
    const session = makeQuestionState();
    const serialized = JSON.stringify({ ...createDefaultPersistedGameData(), session });
    const recovered = parsePersistedGameData(serialized);
    assert.equal(recovered.session?.status, 'question');
    if (recovered.session?.status === 'question') {
      assert.equal(recovered.session.questionStartedAt, 1_000);
      assert.equal(recovered.session.deadline, 21_000);
    }
  });
});

describe('game repository', () => {
  it('saves and restores the session without restarting its deadline; expired sessions resume as timeout', () => {
    const repository = new GameRepository(new MemoryStorageAdapter());
    repository.saveSession(makeQuestionState());
    assert.equal(repository.loadSession(5_000)?.status, 'question');
    const resumedLate = repository.loadSession(21_000);
    assert.equal(resumedLate?.status, 'feedback');
    if (resumedLate?.status === 'feedback') assert.equal(resumedLate.outcome, 'timeout');
  });

  it('clears sessions after completion or explicit reset', () => {
    const repository = new GameRepository(new MemoryStorageAdapter());
    const feedback = submitAnswer(makeQuestionState(), 0, 2_000);
    assert.equal(feedback.status, 'feedback');
    if (feedback.status !== 'feedback') return;
    const completed = { ...feedback, status: 'summary', passed: false, nextLevelUnlocked: false, rank: 1 };
    repository.saveSession(completed);
    assert.equal(repository.loadSession(2_000), null);
    repository.saveSession(makeQuestionState());
    repository.clearSession();
    assert.equal(repository.loadSession(2_000), null);
  });

  it('tracks attempts, best results, unlocks, rank, leaderboard, and adsRemoved', () => {
    const repository = new GameRepository(new MemoryStorageAdapter());
    const key = { category: 'football', subcategory: 'europe', level: 1 };
    repository.recordAttempt(key);
    repository.recordLevelResult({ ...key, score: 850, correctCount: 7 }, 10_000);
    repository.recordLevelResult({ ...key, score: 400, correctCount: 5 }, 11_000);
    const data = repository.load();
    assert.equal(data.progress[0].attempts, 1);
    assert.equal(data.progress[0].bestScore, 850);
    assert.equal(data.progress[0].bestCorrectCount, 7);
    assert.equal(data.progress[0].completed, true);
    assert.deepEqual(repository.getUnlockedLevels('football', 'europe'), [1, 2]);
    assert.equal(repository.getRank(), 2);
    assert.equal(data.leaderboard.length, 2);
    assert.equal(data.leaderboard[0].score, 850);
    assert.equal(repository.getAdsRemoved(), false);
    repository.setAdsRemoved(true);
    assert.equal(repository.getAdsRemoved(), true);
    assert.equal(repository.getHapticsEnabled(), true);
    repository.setHapticsEnabled(false);
    assert.equal(repository.getHapticsEnabled(), false);
  });

  it('falls back to memory when the primary storage throws and keeps using fallback', () => {
    const brokenPrimary = {
      getItem() { throw new Error('blocked'); },
      setItem() { throw new Error('blocked'); },
      removeItem() { throw new Error('blocked'); },
    };
    const fallback = new MemoryStorageAdapter();
    const adapter = new FallbackStorageAdapter(brokenPrimary, fallback);
    const repository = new GameRepository(adapter);
    repository.setAdsRemoved(true);
    assert.equal(repository.getAdsRemoved(), true);
    assert.equal(fallback.getItem('sport-quiz:state') !== null, true);
  });
});
