import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { activateFiftyFifty, startLevel, submitAnswer } from '../src/domain/game.ts';
import { createDefaultPersistedGameData } from '../src/domain/persistenceTypes.ts';
import { parsePersistedGameData } from '../src/domain/persistenceValidation.ts';
import { GameRepository } from '../src/storage/gameRepository.ts';
import { FallbackStorageAdapter, MemoryStorageAdapter } from '../src/storage/storageAdapter.ts';

function makeQuestions() {
  return Array.from({ length: 10 }, (_, index) => ({
    id: `persist-q-${index}`,
    category_l1: 'football',
    category_l2: 'europe',
    category_l3: 'current-league',
    level: 1,
    question: `Question ${index}`,
    options: ['Correct', 'Wrong 1', 'Wrong 2', 'Wrong 3'],
    correctIndex: 0,
  }));
}

function makeQuestionState(random = () => 0.999999) {
  const started = startLevel(makeQuestions(), 1, 1_000, [], 20_000, random);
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

  it('migrates version-one progress and leaderboard keys to the canonical taxonomy', () => {
    const migrated = parsePersistedGameData(JSON.stringify({
      schemaVersion: 1,
      session: null,
      progress: [{ category: 'football', subcategory: 'europe', level: 1, completed: true, bestScore: 720, bestCorrectCount: 8, attempts: 2 }],
      leaderboard: [{ category: 'football', subcategory: 'europe', level: 1, score: 720, correctCount: 8, completedAt: 50 }],
      adsRemoved: false,
      hapticsEnabled: true,
    }));
    assert.deepEqual(migrated.progress[0], {
      category_l1: 'football', category_l2: 'europe', category_l3: 'current-league', level: 1,
      completed: true, bestScore: 720, bestCorrectCount: 8, attempts: 2,
    });
    assert.deepEqual(migrated.leaderboard[0], {
      category_l1: 'football', category_l2: 'europe', category_l3: 'current-league', level: 1,
      score: 720, correctCount: 8, completedAt: 50,
    });
  });

  it('rechecks older quiz completion against the current 8/10 pass threshold without discarding the record', () => {
    const olderData = {
      ...createDefaultPersistedGameData(),
      progress: [{
        category_l1: 'football', category_l2: 'tier_1', category_l3: 'general', level: 1,
        completed: true, bestScore: 700, bestCorrectCount: 7, attempts: 2,
      }],
    };

    const recovered = parsePersistedGameData(JSON.stringify(olderData));
    assert.equal(recovered.progress.length, 1);
    assert.equal(recovered.progress[0].completed, false);
    assert.equal(recovered.progress[0].bestScore, 700);
    assert.equal(recovered.progress[0].bestCorrectCount, 7);
    assert.equal(recovered.progress[0].attempts, 2);
  });

  it('falls back safely from wrong versions, negative values, and invalid field types', () => {
    const invalid = {
      ...createDefaultPersistedGameData(),
      schemaVersion: 999,
      adsRemoved: 'true',
      progress: [{ category_l1: 'football', category_l2: 'europe', category_l3: 'current-league', level: 1, completed: true, bestScore: -5, bestCorrectCount: -1, attempts: -1 }],
      leaderboard: [{ category_l1: 'football', category_l2: 'europe', category_l3: 'current-league', level: 1, score: -3, correctCount: 30, completedAt: NaN }],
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

  it('restores the saved shuffled question and option order without reshuffling', () => {
    const session = makeQuestionState(() => 0);
    const recovered = parsePersistedGameData(JSON.stringify({ ...createDefaultPersistedGameData(), session }));
    assert.ok(recovered.session);
    assert.deepEqual(recovered.session?.questions, session.questions);
    assert.equal(recovered.session?.questions[0].id, 'persist-q-1');
    assert.deepEqual(recovered.session?.questions[0].options, ['Wrong 1', 'Wrong 2', 'Wrong 3', 'Correct']);
    assert.equal(recovered.session?.questions[0].correctIndex, 3);
  });

  it('continues a no-shuffle question with its 50:50 state and correct index intact', () => {
    const storage = new MemoryStorageAdapter();
    const repository = new GameRepository(storage);
    const questions = makeQuestions().map((question) => ({
      ...question,
      options: ['Wrong 1', 'Wrong 2', 'Correct', 'Wrong 3'],
      correctIndex: 2,
      shuffleOptions: false,
    }));
    const started = startLevel(questions, 1, 1_000, [], 20_000, () => 0);
    assert.equal(started.status, 'success');
    if (started.status !== 'success') throw new Error('Expected level to start');

    const helped = activateFiftyFifty(started.state);
    assert.deepEqual(helped.eliminatedOptionIndexes, [0, 1]);
    repository.saveSession(helped);

    const continued = new GameRepository(storage).loadSession(5_000);
    assert.ok(continued);
    if (continued?.status !== 'question') throw new Error('Expected question session to continue');
    const currentQuestion = continued.questions[continued.questionIndex];
    assert.equal(currentQuestion.shuffleOptions, false);
    assert.deepEqual(currentQuestion.options, ['Wrong 1', 'Wrong 2', 'Correct', 'Wrong 3']);
    assert.equal(currentQuestion.correctIndex, 2);
    assert.equal(continued.fiftyFiftyUsed, true);
    assert.deepEqual(continued.eliminatedOptionIndexes, [0, 1]);

    const feedback = submitAnswer(continued, 2, 5_000);
    assert.equal(feedback.status, 'feedback');
    if (feedback.status === 'feedback') assert.equal(feedback.outcome, 'correct');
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
    const key = { category_l1: 'football', category_l2: 'europe', category_l3: 'current-league', level: 1 };
    repository.recordAttempt(key);
    repository.recordLevelResult({ ...key, score: 850, correctCount: 7 }, 10_000);
    repository.recordLevelResult({ ...key, score: 400, correctCount: 5 }, 11_000);
    const data = repository.load();
    assert.equal(data.progress[0].attempts, 1);
    assert.equal(data.progress[0].bestScore, 850);
    assert.equal(data.progress[0].bestCorrectCount, 7);
    assert.equal(data.progress[0].completed, false);
    assert.equal(repository.getRank(), 1);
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
