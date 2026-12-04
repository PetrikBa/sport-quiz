import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  QuestionCatalog,
  getPopularViews,
  resolvePopularItem,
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
    id: `${path.category_l3}-level-${level}-${index}`,
    ...path,
    level,
    question: `Question ${index + 1}`,
    options: ['A', 'B', 'C', 'D'],
    correctIndex: index % 4,
  }));
}

describe('question catalog manifest and lazy loading', () => {
  it('validates the manifest and its popular aliases point at canonical levels', () => {
    assert.equal(validateQuestionCatalogManifest(manifestFixture), true);
    const views = getPopularViews(manifestFixture);
    assert.deepEqual(views.map((view) => view.placement), ['L1', 'L2', 'L3']);
    const canonical = resolvePopularItem(views[0].items[0]);
    assert.deepEqual(canonical, {
      category_l1: 'football', category_l2: 'europe', category_l3: 'current-league', level: 1,
    });

    const invalid = structuredClone(manifestFixture);
    invalid.popularViews[0].items[0].category_l3 = 'missing-branch';
    assert.equal(validateQuestionCatalogManifest(invalid), false);
  });

  it('loads only the selected bundled level and releases its active reference', async () => {
    const requested = [];
    const cache = new MemoryCache();
    const catalog = new QuestionCatalog(async (url) => {
      requested.push(url);
      if (url === '/data/manifest.json') return manifestFixture;
      if (url === '/data/football/germany/borussia-dortmund/level-01.json') {
        return JSON.parse(readFileSync('public/data/football/germany/borussia-dortmund/level-01.json', 'utf8'));
      }
      throw new Error(`Unexpected request: ${url}`);
    }, cache);

    assert.equal((await catalog.loadManifest()).status, 'success');
    const result = await catalog.loadLevel({ category_l1: 'football', category_l2: 'germany', category_l3: 'borussia-dortmund', level: 1 });
    assert.equal(result.status, 'success');
    if (result.status === 'success') {
      assert.equal(result.questions.length, 10);
      assert.ok(result.questions.every((question) => question.options.length === 4));
      assert.equal(result.source, 'bundled');
    }
    assert.deepEqual(requested, ['/data/manifest.json', '/data/football/germany/borussia-dortmund/level-01.json']);
    assert.equal(catalog.hasActiveDataset, true);
    catalog.releaseActiveDataset();
    assert.equal(catalog.hasActiveDataset, false);
  });

  it('validates each currently bundled level dataset against its canonical key', async () => {
    const catalog = new QuestionCatalog(async (url) => {
      if (url === '/data/manifest.json') return manifestFixture;
      return JSON.parse(readFileSync(`public${url}`, 'utf8'));
    }, new MemoryCache());
    await catalog.loadManifest();
    for (const branch of manifestFixture.branches) {
      const result = await catalog.loadLevel({
        category_l1: branch.category_l1,
        category_l2: branch.category_l2,
        category_l3: branch.category_l3,
        level: 1,
      });
      assert.equal(result.status, 'success', branch.category_l3);
      if (result.status === 'success') {
        assert.equal(result.questions.length, 10, branch.category_l3);
        assert.ok(result.questions.every((question) =>
          question.category_l1 === branch.category_l1 &&
          question.category_l2 === branch.category_l2 &&
          question.category_l3 === branch.category_l3 &&
          question.level === 1 && question.options.length === 4), branch.category_l3);
      }
      catalog.releaseActiveDataset();
    }
  });

  it('shows unpopulated levels as Coming soon without requesting a dataset', async () => {
    const requested = [];
    const catalog = new QuestionCatalog(async (url) => {
      requested.push(url);
      return manifestFixture;
    }, new MemoryCache());
    await catalog.loadManifest();
    const result = await catalog.loadLevel({ category_l1: 'football', category_l2: 'germany', category_l3: 'bayern', level: 2 });
    assert.deepEqual(result, { status: 'coming-soon', available: 0 });
    assert.deepEqual(requested, ['/data/manifest.json']);
  });

  it('uses a validated local cache when bundled data cannot be fetched offline', async () => {
    const cache = new MemoryCache();
    const path = { category_l1: 'football', category_l2: 'germany', category_l3: 'bayern' };
    const firstCatalog = new QuestionCatalog(async (url) => {
      if (url === '/data/manifest.json') return manifestFixture;
      return JSON.parse(readFileSync('public/data/football/germany/bayern/level-01.json', 'utf8'));
    }, cache);
    await firstCatalog.loadManifest();
    assert.equal((await firstCatalog.loadLevel({ ...path, level: 1 })).status, 'success');

    const offlineCatalog = new QuestionCatalog(async () => { throw new Error('offline'); }, cache);
    assert.equal((await offlineCatalog.loadManifest()).status, 'success');
    const cached = await offlineCatalog.loadLevel({ ...path, level: 1 });
    assert.equal(cached.status, 'success');
    if (cached.status === 'success') assert.equal(cached.source, 'cache');
  });

  it('loads an available remote level using the manifest path template', async () => {
    const remoteManifest = structuredClone(manifestFixture);
    const branch = remoteManifest.branches.find((item) => item.category_l3 === 'bayern');
    branch.levels['2'] = {
      status: 'available', source: 'remote-cache', offlineAvailable: false,
      questionCount: 10, version: '2.0.0', updatedAt: '2026-12-04T00:00:00Z',
    };
    const requested = [];
    const path = { category_l1: 'football', category_l2: 'germany', category_l3: 'bayern' };
    const catalog = new QuestionCatalog(async (url) => {
      requested.push(url);
      if (url === '/data/manifest.json') return remoteManifest;
      if (url === '/api/question-data/football/germany/bayern/level-2.json') return questionSet(path, 2);
      throw new Error(`Unexpected request: ${url}`);
    }, new MemoryCache());
    await catalog.loadManifest();
    const result = await catalog.loadLevel({ ...path, level: 2 });
    assert.equal(result.status, 'success');
    if (result.status === 'success') assert.equal(result.source, 'remote');
    assert.deepEqual(requested, ['/data/manifest.json', '/api/question-data/football/germany/bayern/level-2.json']);
  });

  it('falls back from a missing bundled asset to its remote copy', async () => {
    const requested = [];
    const path = { category_l1: 'football', category_l2: 'europe', category_l3: 'current-league' };
    const catalog = new QuestionCatalog(async (url) => {
      requested.push(url);
      if (url === '/data/manifest.json') return manifestFixture;
      if (url === '/data/football/europe/current-league/level-01.json') throw new Error('bundled file unavailable');
      if (url === '/api/question-data/football/europe/current-league/level-1.json') return questionSet(path);
      throw new Error(`Unexpected request: ${url}`);
    }, new MemoryCache());
    await catalog.loadManifest();
    const result = await catalog.loadLevel({ ...path, level: 1 });
    assert.equal(result.status, 'success');
    if (result.status === 'success') assert.equal(result.source, 'remote');
    assert.deepEqual(requested, [
      '/data/manifest.json',
      '/data/football/europe/current-league/level-01.json',
      '/api/question-data/football/europe/current-league/level-1.json',
    ]);
  });

  it('rejects invalid or incomplete datasets before gameplay', async () => {
    const path = { category_l1: 'football', category_l2: 'germany', category_l3: 'bayern' };
    const catalog = new QuestionCatalog(async (url) => url === '/data/manifest.json'
      ? manifestFixture
      : questionSet(path).slice(0, 9), new MemoryCache());
    await catalog.loadManifest();
    const result = await catalog.loadLevel({ ...path, level: 1 });
    assert.equal(result.status, 'error');
    if (result.status === 'error') assert.equal(result.available, 0);
  });
});
