import { validateAndFilterQuestions } from '../domain/questionValidation.ts';
import type { TierProgressRule } from '../domain/progress.ts';
import type { CanonicalLevelKey, CategoryPath, Level, Question } from '../domain/question.ts';

export type CatalogQuizStatus = 'available' | 'coming-soon';
export type CatalogSource = 'bundled' | 'remote-cache';

export interface CatalogQuizEntry {
  title: string;
  status: CatalogQuizStatus;
  source: CatalogSource;
  offlineAvailable: boolean;
  url?: string;
  questionCount: number;
  version?: string | number;
  updatedAt?: string;
}

export interface CatalogTier extends TierProgressRule {
  title: string;
  version: string | number;
  updatedAt: string;
  quizzes: Record<Level, CatalogQuizEntry>;
}

export interface QuestionCatalogManifest {
  manifestVersion: number;
  version: string | number;
  updatedAt: string;
  remotePathTemplate: string;
  tiers: CatalogTier[];
}

export interface QuestionCatalogCache {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

export type CatalogLoadResult =
  | { status: 'success'; questions: Question[]; source: 'bundled' | 'cache' | 'remote' }
  | { status: 'coming-soon'; available: 0 }
  | { status: 'error'; reason: string; available: number };

export type ManifestLoadResult =
  | { status: 'success'; manifest: QuestionCatalogManifest; source: 'network' | 'cache' }
  | { status: 'error'; reason: string };

const QUIZZES: readonly Level[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const MANIFEST_CACHE_KEY = 'sport-quiz:content-manifest:v2';
const QUIZ_CACHE_PREFIX = 'sport-quiz:content-quiz:v2:';
const MEMORY_CACHE = new Map<string, string>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isVersion(value: unknown): value is string | number {
  return (typeof value === 'number' && Number.isFinite(value) && value > 0) || isNonEmptyString(value);
}

function isTimestamp(value: unknown): value is string {
  return isNonEmptyString(value) && Number.isFinite(Date.parse(value));
}

function hasCanonicalPath(value: Record<string, unknown>): value is Record<string, unknown> & {
  category_l1: string;
  category_l2: string;
  category_l3: string;
} {
  return isNonEmptyString(value.category_l1) && isNonEmptyString(value.category_l2) && isNonEmptyString(value.category_l3);
}

function validateQuizEntry(value: unknown): value is CatalogQuizEntry {
  if (!isRecord(value) || !isNonEmptyString(value.title) ||
    (value.status !== 'available' && value.status !== 'coming-soon')) return false;
  if (value.source !== 'bundled' && value.source !== 'remote-cache') return false;
  if (typeof value.offlineAvailable !== 'boolean' || typeof value.questionCount !== 'number' ||
    !Number.isInteger(value.questionCount) || value.questionCount < 0) return false;
  if (value.status === 'coming-soon') return value.questionCount === 0;
  if (value.questionCount !== 10) return false;
  if (value.source === 'bundled' && !isNonEmptyString(value.url)) return false;
  if (value.source === 'remote-cache' && (!isVersion(value.version) || !isTimestamp(value.updatedAt))) return false;
  if (value.version !== undefined && !isVersion(value.version)) return false;
  if (value.updatedAt !== undefined && !isTimestamp(value.updatedAt)) return false;
  return true;
}

export function validateQuestionCatalogManifest(value: unknown): value is QuestionCatalogManifest {
  if (!isRecord(value) || !Number.isInteger(value.manifestVersion) || Number(value.manifestVersion) < 1 ||
    !isVersion(value.version) || !isTimestamp(value.updatedAt) || !isNonEmptyString(value.remotePathTemplate) ||
    !Array.isArray(value.tiers) || value.tiers.length === 0) return false;

  const tiers = new Map<string, CatalogTier>();
  for (const candidate of value.tiers) {
    if (!isRecord(candidate) || !hasCanonicalPath(candidate) || !isNonEmptyString(candidate.tierId) ||
      !isNonEmptyString(candidate.title) || candidate.category_l2 !== candidate.tierId ||
      typeof candidate.order !== 'number' || !Number.isInteger(candidate.order) || candidate.order < 1 ||
      typeof candidate.minCompletedQuizzes !== 'number' || !Number.isInteger(candidate.minCompletedQuizzes) || candidate.minCompletedQuizzes < 0 ||
      (candidate.unlockAfterTier !== undefined && !isNonEmptyString(candidate.unlockAfterTier)) ||
      !isVersion(candidate.version) || !isTimestamp(candidate.updatedAt) || !isRecord(candidate.quizzes)) return false;
    if (candidate.tierId !== `tier_${candidate.order}`) return false;
    const quizzes = candidate.quizzes as Record<string, unknown>;
    if (!QUIZZES.every((quiz) => validateQuizEntry(quizzes[String(quiz)]))) return false;
    const tierKey = JSON.stringify([candidate.category_l1, candidate.tierId]);
    if (tiers.has(tierKey)) return false;
    if (candidate.order === 1 && (candidate.unlockAfterTier !== undefined || candidate.minCompletedQuizzes !== 0)) return false;
    if (candidate.order > 1 && candidate.unlockAfterTier === undefined) return false;
    if (candidate.unlockAfterTier !== undefined && Number(candidate.minCompletedQuizzes) < 1) return false;
    tiers.set(tierKey, candidate as unknown as CatalogTier);
  }

  for (const tier of tiers.values()) {
    if (tier.unlockAfterTier === undefined) continue;
    const previous = tiers.get(JSON.stringify([tier.category_l1, tier.unlockAfterTier]));
    if (!previous || previous.order >= tier.order) return false;
  }
  return true;
}

export function pathKey(path: CategoryPath): string {
  return JSON.stringify([path.category_l1, path.category_l2, path.category_l3]);
}

export function quizCacheKey(key: CanonicalLevelKey, version: string | number, updatedAt: string): string {
  return `${QUIZ_CACHE_PREFIX}${encodeURIComponent(JSON.stringify([key.category_l1, key.category_l2, key.category_l3, key.level, version, updatedAt]))}`;
}

export function getCatalogTier(manifest: QuestionCatalogManifest, path: CategoryPath): CatalogTier | undefined {
  return manifest.tiers.find((tier) => pathKey(tier) === pathKey(path));
}

export function getCatalogQuiz(manifest: QuestionCatalogManifest, key: CanonicalLevelKey): CatalogQuizEntry | undefined {
  return getCatalogTier(manifest, key)?.quizzes[key.level];
}

export function getTierProgressRules(manifest: QuestionCatalogManifest): TierProgressRule[] {
  return manifest.tiers.map((tier) => ({
    tierId: tier.tierId,
    category_l1: tier.category_l1,
    category_l2: tier.category_l2,
    category_l3: tier.category_l3,
    order: tier.order,
    unlockAfterTier: tier.unlockAfterTier,
    minCompletedQuizzes: tier.minCompletedQuizzes,
  }));
}

function defaultCache(): QuestionCatalogCache {
  return {
    get(key) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return MEMORY_CACHE.get(key) ?? null;
      }
    },
    set(key, value) {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        MEMORY_CACHE.set(key, value);
      }
    },
  };
}

async function browserFetchJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json() as Promise<unknown>;
}

export class QuestionCatalog {
  private readonly cache: QuestionCatalogCache;
  private readonly fetchJson: (url: string) => Promise<unknown>;
  private readonly baseUrl: string;
  private activeDataset: Question[] | null = null;
  private loadGeneration = 0;
  private manifestValue: QuestionCatalogManifest | null = null;

  constructor(
    fetchJson: (url: string) => Promise<unknown> = browserFetchJson,
    cache: QuestionCatalogCache = defaultCache(),
    baseUrl = '',
  ) {
    this.fetchJson = fetchJson;
    this.cache = cache;
    this.baseUrl = baseUrl;
  }

  get manifest(): QuestionCatalogManifest | null {
    return this.manifestValue;
  }

  get hasActiveDataset(): boolean {
    return this.activeDataset !== null;
  }

  releaseActiveDataset(): void {
    this.loadGeneration += 1;
    this.activeDataset = null;
  }

  async loadManifest(): Promise<ManifestLoadResult> {
    try {
      const manifest = await this.fetchJson(this.url('/data/manifest.json'));
      if (!validateQuestionCatalogManifest(manifest)) throw new Error('Manifest validation failed.');
      this.manifestValue = manifest;
      this.cache.set(MANIFEST_CACHE_KEY, JSON.stringify(manifest));
      return { status: 'success', manifest, source: 'network' };
    } catch (error) {
      const cached = this.cache.get(MANIFEST_CACHE_KEY);
      if (cached !== null) {
        try {
          const manifest: unknown = JSON.parse(cached);
          if (validateQuestionCatalogManifest(manifest)) {
            this.manifestValue = manifest;
            return { status: 'success', manifest, source: 'cache' };
          }
        } catch {
          // Invalid cached manifests are ignored; the UI receives a recoverable load error.
        }
      }
      return { status: 'error', reason: error instanceof Error ? error.message : 'Unable to load content manifest.' };
    }
  }

  async loadLevel(key: CanonicalLevelKey): Promise<CatalogLoadResult> {
    this.releaseActiveDataset();
    const generation = this.loadGeneration;
    const manifest = this.manifestValue;
    if (!manifest) return { status: 'error', reason: 'Content manifest is not available.', available: 0 };
    const tier = getCatalogTier(manifest, key);
    const entry = getCatalogQuiz(manifest, key);
    if (!tier || !entry) return { status: 'error', reason: 'This quiz is not listed in the content manifest.', available: 0 };
    if (entry.status === 'coming-soon') return { status: 'coming-soon', available: 0 };

    const version = entry.version ?? tier.version;
    const updatedAt = entry.updatedAt ?? tier.updatedAt;
    const cacheKey = quizCacheKey(key, version, updatedAt);
    const cached = this.readCachedDataset(cacheKey, key);
    const urls = this.datasetUrls(manifest, entry, key);
    if (entry.source === 'remote-cache' && cached) return this.activate(cached, 'cache', generation);

    let lastError = 'Unable to load this quiz.';
    for (const url of urls) {
      try {
        const raw = await this.fetchJson(url);
        const questions = this.validateDataset(raw, key);
        if (questions === null) throw new Error('Question dataset validation failed.');
        this.cache.set(cacheKey, JSON.stringify(raw));
        return this.activate(questions, entry.url && url === this.url(entry.url) ? 'bundled' : 'remote', generation);
      } catch (error) {
        lastError = error instanceof Error ? error.message : lastError;
      }
    }
    if (cached) return this.activate(cached, 'cache', generation);
    return { status: 'error', reason: lastError, available: 0 };
  }

  private readCachedDataset(cacheKey: string, key: CanonicalLevelKey): Question[] | null {
    const serialized = this.cache.get(cacheKey);
    if (serialized === null) return null;
    try {
      return this.validateDataset(JSON.parse(serialized) as unknown, key);
    } catch {
      return null;
    }
  }

  private validateDataset(raw: unknown, key: CanonicalLevelKey): Question[] | null {
    if (!Array.isArray(raw) || raw.length !== 10) return null;
    const result = validateAndFilterQuestions(raw, key);
    if (result.status !== 'success' || result.questions.length !== 10) return null;
    if (result.questions.some((question) => question.options.length !== 4)) return null;
    return result.questions;
  }

  private activate(questions: Question[], source: 'bundled' | 'cache' | 'remote', generation: number): CatalogLoadResult {
    if (generation === this.loadGeneration) this.activeDataset = questions;
    return { status: 'success', questions, source };
  }

  private datasetUrls(manifest: QuestionCatalogManifest, entry: CatalogQuizEntry, key: CanonicalLevelKey): string[] {
    const template = manifest.remotePathTemplate
      .replaceAll('{category_l1}', encodeURIComponent(key.category_l1))
      .replaceAll('{category_l2}', encodeURIComponent(key.category_l2))
      .replaceAll('{category_l3}', encodeURIComponent(key.category_l3))
      .replaceAll('{level}', String(key.level));
    const remoteUrl = this.url(template);
    const urls = entry.source === 'bundled'
      ? [entry.url ? this.url(entry.url) : remoteUrl, remoteUrl]
      : [remoteUrl, ...(entry.url ? [this.url(entry.url)] : [])];
    return [...new Set(urls)];
  }

  private url(path: string): string {
    return `${this.baseUrl}${path}`;
  }
}
