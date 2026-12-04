import { validateAndFilterQuestions } from '../domain/questionValidation.ts';
import type { CanonicalLevelKey, CategoryPath, Level, Question } from '../domain/question.ts';

export type CatalogLevelStatus = 'available' | 'coming-soon';
export type CatalogSource = 'bundled' | 'remote-cache';

export interface CatalogLevelEntry {
  status: CatalogLevelStatus;
  source: CatalogSource;
  offlineAvailable: boolean;
  url?: string;
  questionCount: number;
  version?: string | number;
  updatedAt?: string;
}

export interface CatalogBranch extends CategoryPath {
  version: string | number;
  updatedAt: string;
  levels: Record<Level, CatalogLevelEntry>;
}

export interface PopularItem extends CanonicalLevelKey {
  order: number;
}

export interface PopularView {
  placement: 'L1' | 'L2' | 'L3';
  selectionPath: string[];
  title: string;
  items: PopularItem[];
}

export interface QuestionCatalogManifest {
  manifestVersion: number;
  version: string | number;
  updatedAt: string;
  remotePathTemplate: string;
  branches: CatalogBranch[];
  popularViews: PopularView[];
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

const LEVELS: readonly Level[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const MANIFEST_CACHE_KEY = 'sport-quiz:content-manifest:v1';
const LEVEL_CACHE_PREFIX = 'sport-quiz:content-level:v1:';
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

function isLevel(value: unknown): value is Level {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10;
}

function hasCanonicalPath(value: Record<string, unknown>): value is Record<string, unknown> & {
  category_l1: string;
  category_l2: string;
  category_l3: string;
} {
  return isNonEmptyString(value.category_l1) && isNonEmptyString(value.category_l2) && isNonEmptyString(value.category_l3);
}

function validateLevelEntry(value: unknown): value is CatalogLevelEntry {
  if (!isRecord(value) || (value.status !== 'available' && value.status !== 'coming-soon')) return false;
  if (value.source !== 'bundled' && value.source !== 'remote-cache') return false;
  if (typeof value.offlineAvailable !== 'boolean' || typeof value.questionCount !== 'number' || !Number.isInteger(value.questionCount) || value.questionCount < 0) return false;
  if (value.status === 'coming-soon') return value.questionCount === 0;
  if (value.questionCount < 10) return false;
  if (value.source === 'bundled' && !isNonEmptyString(value.url)) return false;
  if (value.source === 'remote-cache' && (!isVersion(value.version) || !isTimestamp(value.updatedAt))) return false;
  if (value.version !== undefined && !isVersion(value.version)) return false;
  if (value.updatedAt !== undefined && !isTimestamp(value.updatedAt)) return false;
  return true;
}

export function validateQuestionCatalogManifest(value: unknown): value is QuestionCatalogManifest {
  if (!isRecord(value) || !Number.isInteger(value.manifestVersion) || Number(value.manifestVersion) < 1 ||
    !isVersion(value.version) || !isTimestamp(value.updatedAt) || !isNonEmptyString(value.remotePathTemplate) ||
    !Array.isArray(value.branches) || !Array.isArray(value.popularViews)) return false;

  const branches = new Map<string, CatalogBranch>();
  for (const candidate of value.branches) {
    if (!isRecord(candidate) || !hasCanonicalPath(candidate) || !isVersion(candidate.version) ||
      !isTimestamp(candidate.updatedAt) || !isRecord(candidate.levels)) return false;
    const levels = candidate.levels;
    if (!LEVELS.every((level) => validateLevelEntry(levels[String(level)]))) return false;
    const key = pathKey(candidate as unknown as CategoryPath);
    if (branches.has(key)) return false;
    branches.set(key, candidate as unknown as CatalogBranch);
  }

  for (const candidate of value.popularViews) {
    if (!isRecord(candidate) || !['L1', 'L2', 'L3'].includes(String(candidate.placement)) ||
      !Array.isArray(candidate.selectionPath) || !candidate.selectionPath.every(isNonEmptyString) ||
      !isNonEmptyString(candidate.title) || !Array.isArray(candidate.items)) return false;
    const selectionPath = candidate.selectionPath as string[];
    if ((candidate.placement === 'L1' && (selectionPath.length !== 1 || selectionPath[0] !== 'popular')) ||
      (candidate.placement === 'L2' && (selectionPath.length !== 2 || selectionPath[1] !== 'popular')) ||
      (candidate.placement === 'L3' && (selectionPath.length !== 3 || selectionPath[2] !== 'popular'))) return false;
    for (const item of candidate.items) {
      if (!isRecord(item) || !hasCanonicalPath(item) || !isLevel(item.level) ||
        !Number.isInteger(item.order) || Number(item.order) < 1) return false;
      const branch = branches.get(pathKey(item as unknown as CategoryPath));
      if (!branch || branch.levels[item.level].status !== 'available') return false;
      if (candidate.placement === 'L2' && item.category_l1 !== selectionPath[0]) return false;
      if (candidate.placement === 'L3' && (item.category_l1 !== selectionPath[0] || item.category_l2 !== selectionPath[1])) return false;
    }
  }
  return true;
}

export function pathKey(path: CategoryPath): string {
  return JSON.stringify([path.category_l1, path.category_l2, path.category_l3]);
}

export function levelCacheKey(key: CanonicalLevelKey, version: string | number, updatedAt: string): string {
  return `${LEVEL_CACHE_PREFIX}${encodeURIComponent(JSON.stringify([key.category_l1, key.category_l2, key.category_l3, key.level, version, updatedAt]))}`;
}

export function getCatalogBranch(manifest: QuestionCatalogManifest, path: CategoryPath): CatalogBranch | undefined {
  return manifest.branches.find((branch) => pathKey(branch) === pathKey(path));
}

export function getCatalogLevel(manifest: QuestionCatalogManifest, key: CanonicalLevelKey): CatalogLevelEntry | undefined {
  return getCatalogBranch(manifest, key)?.levels[key.level];
}

export function getPopularViews(manifest: QuestionCatalogManifest, placement?: PopularView['placement']): PopularView[] {
  return manifest.popularViews
    .filter((view) => placement === undefined || view.placement === placement)
    .map((view) => ({ ...view, items: [...view.items].sort((left, right) => left.order - right.order) }));
}

export function resolvePopularItem(item: PopularItem): CanonicalLevelKey {
  return {
    category_l1: item.category_l1,
    category_l2: item.category_l2,
    category_l3: item.category_l3,
    level: item.level,
  };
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
    const branch = getCatalogBranch(manifest, key);
    const entry = getCatalogLevel(manifest, key);
    if (!branch || !entry) return { status: 'error', reason: 'This level is not listed in the content manifest.', available: 0 };
    if (entry.status === 'coming-soon') return { status: 'coming-soon', available: 0 };

    const version = entry.version ?? branch.version;
    const updatedAt = entry.updatedAt ?? branch.updatedAt;
    const cacheKey = levelCacheKey(key, version, updatedAt);
    const cached = this.readCachedDataset(cacheKey, key);
    const urls = this.datasetUrls(manifest, entry, key);
    const orderedUrls = urls;

    if (entry.source === 'remote-cache' && cached) {
      return this.activate(cached, 'cache', generation);
    }

    let lastError = 'Unable to load this level.';
    for (const url of orderedUrls) {
      try {
        const raw = await this.fetchJson(url);
        const questions = this.validateDataset(raw, key);
        if (questions === null) throw new Error('Question dataset validation failed.');
        this.cache.set(cacheKey, JSON.stringify(raw));
        return this.activate(questions, url === entry.url ? 'bundled' : 'remote', generation);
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

  private datasetUrls(
    manifest: QuestionCatalogManifest,
    entry: CatalogLevelEntry,
    key: CanonicalLevelKey,
  ): string[] {
    const urls: string[] = [];
    const template = manifest.remotePathTemplate
      .replaceAll('{category_l1}', encodeURIComponent(key.category_l1))
      .replaceAll('{category_l2}', encodeURIComponent(key.category_l2))
      .replaceAll('{category_l3}', encodeURIComponent(key.category_l3))
      .replaceAll('{level}', String(key.level));
    const remoteUrl = this.url(template);
    if (entry.source === 'bundled') {
      if (entry.url) urls.push(this.url(entry.url));
      urls.push(remoteUrl);
    } else {
      urls.push(remoteUrl);
      if (entry.url) urls.push(this.url(entry.url));
    }
    return [...new Set(urls)];
  }

  private url(path: string): string {
    return `${this.baseUrl}${path}`;
  }
}
