import type { CatalogTier, QuestionCatalogManifest } from '../data/questionCatalog.ts';
import { getTierProgressRules } from '../data/questionCatalog.ts';
import { getUnlockedQuizzes, isTierUnlocked } from '../domain/progress.ts';
import type { ProgressEntry } from '../domain/progress.ts';
import type { Level } from '../domain/question.ts';

export const SPORT_OPTIONS = [
  { id: 'football', label: 'Football', state: 'active', disabled: false },
  { id: 'hockey', label: 'Hockey', state: 'coming-soon', disabled: true },
  { id: 'tennis', label: 'Tennis', state: 'coming-soon', disabled: true },
  { id: 'basketball', label: 'Basketball', state: 'coming-soon', disabled: true },
] as const;

const QUIZ_SLOTS: readonly Level[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export type MenuQuizState = 'coming-soon' | 'completed' | 'unlocked' | 'locked';

export interface MenuQuizViewState {
  level: Level;
  title: string;
  state: MenuQuizState;
  available: boolean;
  completed: boolean;
  unlocked: boolean;
  canStart: boolean;
  bestCorrectCount: number | null;
}

export interface MenuTierViewState {
  tier: CatalogTier;
  unlocked: boolean;
  completedCount: number;
  unlockCompletedCount: number | null;
  unlockRequiredCount: number;
  quizzes: MenuQuizViewState[];
}

function countCompleted(progress: readonly ProgressEntry[], tier: CatalogTier): number {
  return new Set(progress
    .filter((entry) => entry.category_l1 === tier.category_l1 &&
      entry.category_l2 === tier.category_l2 && entry.category_l3 === tier.category_l3 && entry.completed)
    .map((entry) => entry.level)).size;
}

export function buildMenuTierViewStates(
  manifest: QuestionCatalogManifest,
  progress: readonly ProgressEntry[],
): MenuTierViewState[] {
  const tiers = manifest.tiers.filter((tier) => tier.category_l1 === 'football')
    .sort((left, right) => left.order - right.order);
  const rules = getTierProgressRules(manifest);

  return tiers.map((tier) => {
    const rule = rules.find((candidate) => candidate.tierId === tier.tierId && candidate.category_l1 === tier.category_l1);
    const unlocked = rule !== undefined && isTierUnlocked(rule, rules, progress);
    const prerequisite = tier.unlockAfterTier
      ? tiers.find((candidate) => candidate.category_l1 === tier.category_l1 && candidate.tierId === tier.unlockAfterTier)
      : undefined;
    const availableSlots = QUIZ_SLOTS.filter((level) => {
      const entry = tier.quizzes[level];
      return entry.status === 'available' && entry.questionCount === 10;
    });
    const unlockedSlots = rule ? getUnlockedQuizzes(rule, rules, progress, availableSlots) : [];

    return {
      tier,
      unlocked,
      completedCount: countCompleted(progress, tier),
      unlockCompletedCount: prerequisite ? countCompleted(progress, prerequisite) : null,
      unlockRequiredCount: tier.minCompletedQuizzes,
      quizzes: QUIZ_SLOTS.map((level) => {
        const content = tier.quizzes[level];
        const progressEntry = progress.find((entry) => entry.category_l1 === tier.category_l1 &&
          entry.category_l2 === tier.category_l2 && entry.category_l3 === tier.category_l3 && entry.level === level);
        const available = content.status === 'available' && content.questionCount === 10;
        const completed = progressEntry?.completed === true;
        const quizUnlocked = unlockedSlots.includes(level);

        return {
          level,
          title: content.title,
          state: !available ? 'coming-soon' : completed ? 'completed' : quizUnlocked ? 'unlocked' : 'locked',
          available,
          completed,
          unlocked: quizUnlocked,
          canStart: available && quizUnlocked,
          bestCorrectCount: progressEntry ? progressEntry.bestCorrectCount : null,
        };
      }),
    };
  });
}
