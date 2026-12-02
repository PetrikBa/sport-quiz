export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryStorageAdapter implements StorageAdapter {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

export class LocalStorageAdapter implements StorageAdapter {
  private readonly storage: Storage;

  constructor(storage: Storage) {
    this.storage = storage;
  }

  getItem(key: string): string | null {
    return this.storage.getItem(key);
  }

  setItem(key: string, value: string): void {
    this.storage.setItem(key, value);
  }

  removeItem(key: string): void {
    this.storage.removeItem(key);
  }
}

export class FallbackStorageAdapter implements StorageAdapter {
  private usingFallback = false;
  private readonly primary: StorageAdapter;
  private readonly fallback: StorageAdapter;

  constructor(primary: StorageAdapter, fallback: StorageAdapter) {
    this.primary = primary;
    this.fallback = fallback;
  }

  getItem(key: string): string | null {
    if (this.usingFallback) return this.fallback.getItem(key);
    try {
      return this.primary.getItem(key);
    } catch {
      this.usingFallback = true;
      return this.fallback.getItem(key);
    }
  }

  setItem(key: string, value: string): void {
    if (this.usingFallback) {
      this.fallback.setItem(key, value);
      return;
    }
    try {
      this.primary.setItem(key, value);
    } catch {
      this.usingFallback = true;
      this.fallback.setItem(key, value);
    }
  }

  removeItem(key: string): void {
    if (this.usingFallback) {
      this.fallback.removeItem(key);
      return;
    }
    try {
      this.primary.removeItem(key);
    } catch {
      this.usingFallback = true;
      this.fallback.removeItem(key);
    }
  }
}

export function createBrowserStorageAdapter(): StorageAdapter {
  const fallback = new MemoryStorageAdapter();
  try {
    return new FallbackStorageAdapter(new LocalStorageAdapter(globalThis.localStorage), fallback);
  } catch {
    return fallback;
  }
}
