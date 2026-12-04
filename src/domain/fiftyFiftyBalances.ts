import type { CanonicalLevelKey } from './question.ts';

export interface FiftyFiftyBalanceRecord {
  quizKey: CanonicalLevelKey;
  attemptId: string;
  balance: number;
  updatedAt: number;
}

export function canonicalQuizKeyId(key: CanonicalLevelKey): string {
  return JSON.stringify([key.category_l1, key.category_l2, key.category_l3, key.level]);
}

export function sameCanonicalQuiz(left: CanonicalLevelKey, right: CanonicalLevelKey): boolean {
  return canonicalQuizKeyId(left) === canonicalQuizKeyId(right);
}

export function upsertFiftyFiftyBalance(
  balances: readonly FiftyFiftyBalanceRecord[],
  next: FiftyFiftyBalanceRecord,
): FiftyFiftyBalanceRecord[] {
  const keyId = canonicalQuizKeyId(next.quizKey);
  return [
    ...balances.filter((entry) => canonicalQuizKeyId(entry.quizKey) !== keyId),
    { ...next, quizKey: { ...next.quizKey } },
  ].sort((left, right) => canonicalQuizKeyId(left.quizKey).localeCompare(canonicalQuizKeyId(right.quizKey)));
}

export function mergeFiftyFiftyBalances(
  local: readonly FiftyFiftyBalanceRecord[],
  remote: readonly FiftyFiftyBalanceRecord[],
): FiftyFiftyBalanceRecord[] {
  const merged = new Map(local.map((entry) => [canonicalQuizKeyId(entry.quizKey), { ...entry, quizKey: { ...entry.quizKey } }]));
  for (const remoteEntry of remote) {
    const keyId = canonicalQuizKeyId(remoteEntry.quizKey);
    const localEntry = merged.get(keyId);
    if (!localEntry) {
      merged.set(keyId, { ...remoteEntry, quizKey: { ...remoteEntry.quizKey } });
      continue;
    }
    if (localEntry.attemptId !== remoteEntry.attemptId) continue;
    if (remoteEntry.updatedAt > localEntry.updatedAt) {
      merged.set(keyId, { ...remoteEntry, quizKey: { ...remoteEntry.quizKey } });
    }
  }
  return [...merged.values()].sort((left, right) => canonicalQuizKeyId(left.quizKey).localeCompare(canonicalQuizKeyId(right.quizKey)));
}
