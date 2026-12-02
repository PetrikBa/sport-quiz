export const DEFAULT_QUESTION_DURATION_MS = 15_000;

export function getRemainingTimeMs(deadline: number, now: number): number {
  if (!Number.isFinite(deadline) || !Number.isFinite(now)) return 0;
  return Math.max(0, deadline - now);
}

export function getRemainingSeconds(deadline: number, now: number): number {
  return Math.ceil(getRemainingTimeMs(deadline, now) / 1_000);
}

export function hasTimeExpired(deadline: number, now: number): boolean {
  return getRemainingTimeMs(deadline, now) === 0;
}
