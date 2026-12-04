let fallbackCounter = 0;

export function createUniqueId(prefix: string, now = Date.now(), random = Math.random): string {
  try {
    const uuid = globalThis.crypto?.randomUUID?.();
    if (uuid) return `${prefix}_${uuid}`;
  } catch {
    // Fall through to a local identifier for environments without Web Crypto.
  }

  fallbackCounter += 1;
  const randomPart = Math.floor(random() * 0x1_0000_0000).toString(36);
  return `${prefix}_${Math.trunc(now).toString(36)}_${fallbackCounter.toString(36)}_${randomPart}`;
}

export function createAttemptId(): string {
  return createUniqueId('attempt');
}
