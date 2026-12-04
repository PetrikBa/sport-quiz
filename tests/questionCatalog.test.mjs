import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  getCatalogTier,
  QuestionCatalog,
  validateQuestionCatalogManifest,
} from '../src/data/questionCatalog.ts';

const manifestFixture = JSON.parse(readFileSync('public/data/manifest.json', 'utf8'));

class MemoryCache {
  values = new Map();
  get(key) { return this.values.get(key) ?? null; }
  set(key, value) { this.values.set(key, value); }
}

function questionSet(path, level = 1) {
  return Array.from({ length: 10 }, (_, index) => ({
    id: `${path.category_l2}-quiz-${level}-${index}`,
    ...path,
    level,
    question: `Question ${index + 1}`,
    options: ['A', 'B', 'C', 'D'],
    correctIndex: index % 4,
  }));
}

describe('tiered question catalog manifest and lazy loading', () => {
  it('validates ordered tiers, ten quiz slots, and generic unlock metadata', () => {
    assert.equal(validateQuestionCatalogManifest(manifestFixture), true);
    assert.deepEqual(manifestFixture.tiers.map((tier) => tier.tierId), ['tier_1', 'tier_2', 'tier_3']);
    assert.equal(manifestFixture.tiers[0].minCompletedQuizzes, 0);
    assert.equal(manifestFixture.tiers[1].minCompletedQuizzes, 3);
    assert.equal(manifestFixture.tiers[1].unlockAfterTier, 'tier_1');
    assert.equal(manifestFixture.tiers[2].minCompletedQuizzes, 3);
    assert.equal(manifestFixture.tiers[2].unlockAfterTier, 'tier_2');
    assert.ok(manifestFixture.tiers.every((tier) => Object.keys(tier.quizzes).length === 10));
    assert.equal('popularViews' in manifestFixture, false);

    const invalid = structuredClone(manifestFixture);
    invalid.tiers[2].unlockAfterTier = 'missing-tier';
    assert.equal(validateQuestionCatalogManifest(invalid), false);
  });

  it('loads only the selected bundled quiz and releases its active reference', async () => {
    const requested = [];
    const catalog = new QuestionCatalog(async (url) => {
      requested.push(url);
      if (url === '/data/manifest.json') return manifestFixture;
      if (url === '/data/football/tier_2/competitions/quiz-01.json') {
        return JSON.parse(readFileSync('public/data/football/tier_2/competitions/quiz-01.json', 'utf8'));
      }
      throw new Error(`Unexpected request: ${url}`);
    }, new MemoryCache());

    assert.equal((await catalog.loadManifest()).status, 'success');
    const result = await catalog.loadLevel({ category_l1: 'football', category_l2: 'tier_2', category_l3: 'competitions', level: 1 });
    assert.equal(result.status, 'success');
    if (result.status === 'success') {
      assert.equal(result.questions.length, 10);
      assert.ok(result.questions.every((question) => question.options.length === 4));
      assert.equal(result.source, 'bundled');
    }
    assert.deepEqual(requested, ['/data/manifest.json', '/data/football/tier_2/competitions/quiz-01.json']);
    assert.equal(catalog.hasActiveDataset, true);
    catalog.releaseActiveDataset();
    assert.equal(catalog.hasActiveDataset, false);
  });

  it('validates every bundled quiz against its canonical tier and quiz key', async () => {
    const catalog = new QuestionCatalog(async (url) => {
      if (url === '/data/manifest.json') return manifestFixture;
      return JSON.parse(readFileSync(`public${url}`, 'utf8'));
    }, new MemoryCache());
    await catalog.loadManifest();
    for (const tier of manifestFixture.tiers) {
      for (const quiz of Object.keys(tier.quizzes).map(Number).filter((number) => tier.quizzes[number].status === 'available')) {
        const result = await catalog.loadLevel({
          category_l1: tier.category_l1,
          category_l2: tier.category_l2,
          category_l3: tier.category_l3,
          level: quiz,
        });
        assert.equal(result.status, 'success', `${tier.tierId} quiz ${quiz}`);
        if (result.status === 'success') {
          assert.equal(result.questions.length, 10);
          assert.ok(result.questions.every((question) => question.category_l1 === tier.category_l1 &&
            question.category_l2 === tier.category_l2 && question.category_l3 === tier.category_l3 &&
            question.level === quiz && question.options.length === 4));
        }
        catalog.releaseActiveDataset();
      }
    }
  });

  it('shows an unpopulated quiz as Coming soon without requesting its dataset', async () => {
    const requested = [];
    const catalog = new QuestionCatalog(async (url) => {
      requested.push(url);
      return manifestFixture;
    }, new MemoryCache());
    await catalog.loadManifest();
    const result = await catalog.loadLevel({ category_l1: 'football', category_l2: 'tier_1', category_l3: 'general', level: 4 });
    assert.deepEqual(result, { status: 'coming-soon', available: 0 });
    assert.deepEqual(requested, ['/data/manifest.json']);
  });

  it('uses a validated local cache when bundled data cannot be fetched offline', async () => {
    const cache = new MemoryCache();
    const path = { category_l1: 'football', category_l2: 'tier_3', category_l3: 'clubs-specialities' };
    const firstCatalog = new QuestionCatalog(async (url) => {
      if (url === '/data/manifest.json') return manifestFixture;
      return JSON.parse(readFileSync('public/data/football/tier_3/clubs-specialities/quiz-01.json', 'utf8'));
    }, cache);
    await firstCatalog.loadManifest();
    assert.equal((await firstCatalog.loadLevel({ ...path, level: 1 })).status, 'success');

    const offlineCatalog = new QuestionCatalog(async () => { throw new Error('offline'); }, cache);
    assert.equal((await offlineCatalog.loadManifest()).status, 'success');
    const cached = await offlineCatalog.loadLevel({ ...path, level: 1 });
    assert.equal(cached.status, 'success');
    if (cached.status === 'success') assert.equal(cached.source, 'cache');
  });

  it('loads an available remote quiz using the manifest path template', async () => {
    const remoteManifest = structuredClone(manifestFixture);
    const tier = getCatalogTier(remoteManifest, { category_l1: 'football', category_l2: 'tier_2', category_l3: 'competitions' });
    tier.quizzes['3'] = {
      title: 'Remote competition quiz', status: 'available', source: 'remote-cache', offlineAvailable: false,
      questionCount: 10, version: '2.0.0', updatedAt: '2026-12-04T00:00:00Z',
    };
    const requested = [];
    const path = { category_l1: 'football', category_l2: 'tier_2', category_l3: 'competitions' };
    const catalog = new QuestionCatalog(async (url) => {
      requested.push(url);
      if (url === '/data/manifest.json') return remoteManifest;
      if (url === '/api/question-data/football/tier_2/competitions/quiz-3.json') return questionSet(path, 3);
      throw new Error(`Unexpected request: ${url}`);
    }, new MemoryCache());
    assert.equal((await catalog.loadManifest()).status, 'success');
    const result = await catalog.loadLevel({ ...path, level: 3 });
    assert.equal(result.status, 'success');
    if (result.status === 'success') assert.equal(result.source, 'remote');
    assert.deepEqual(requested, ['/data/manifest.json', '/api/question-data/football/tier_2/competitions/quiz-3.json']);
  });

  it('falls back from a missing bundled file to its remote copy', async () => {
    const requested = [];
    const path = { category_l1: 'football', category_l2: 'tier_1', category_l3: 'general' };
    const catalog = new QuestionCatalog(async (url) => {
      requested.push(url);
      if (url === '/data/manifest.json') return manifestFixture;
      if (url === '/data/football/tier_1/general/quiz-01.json') throw new Error('bundled file unavailable');
      if (url === '/api/question-data/football/tier_1/general/quiz-1.json') return questionSet(path);
      throw new Error(`Unexpected request: ${url}`);
    }, new MemoryCache());
    await catalog.loadManifest();
    const result = await catalog.loadLevel({ ...path, level: 1 });
    assert.equal(result.status, 'success');
    if (result.status === 'success') assert.equal(result.source, 'remote');
    assert.deepEqual(requested, [
      '/data/manifest.json',
      '/data/football/tier_1/general/quiz-01.json',
      '/api/question-data/football/tier_1/general/quiz-1.json',
    ]);
  });

  it('rejects incomplete datasets before gameplay', async () => {
    const path = { category_l1: 'football', category_l2: 'tier_1', category_l3: 'general' };
    const catalog = new QuestionCatalog(async (url) => url === '/data/manifest.json'
      ? manifestFixture
      : questionSet(path).slice(0, 9), new MemoryCache());
    await catalog.loadManifest();
    const result = await catalog.loadLevel({ ...path, level: 1 });
    assert.equal(result.status, 'error');
    if (result.status === 'error') assert.equal(result.available, 0);
  });
});
