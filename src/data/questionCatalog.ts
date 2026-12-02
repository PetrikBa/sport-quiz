import currentQuestions from '../domain/data/football/current.json';
import europeQuestions from '../domain/data/football/europe.json';
import decadeQuestions from '../domain/data/football/2010-2020.json';
import type { Level, Question, Subcategory } from '../domain/question.ts';
import { validateQuestionDataset } from '../domain/questionValidation.ts';

const RAW_DATASETS: Partial<Record<Subcategory, unknown>> = {
  current: currentQuestions,
  europe: europeQuestions,
  '2010-2020': decadeQuestions,
};

export const AVAILABLE_SUBCATEGORIES: readonly Subcategory[] = [
  'current',
  '2010-2020',
  'europe',
  'usa',
  'south-america',
];

export const SUBCATEGORY_LABELS: Record<Subcategory, string> = {
  current: 'Current season',
  '2010-2020': '2010–2020',
  europe: 'Europe',
  usa: 'USA',
  'south-america': 'South America',
};

export type DatasetResult =
  | { status: 'success'; questions: Question[] }
  | { status: 'error'; reason: 'missing_dataset' | 'invalid_dataset'; available: number };

export function getQuestionsForSubcategory(subcategory: Subcategory): DatasetResult {
  const rawDataset = RAW_DATASETS[subcategory];
  if (rawDataset === undefined) return { status: 'error', reason: 'missing_dataset', available: 0 };
  const result = validateQuestionDataset(rawDataset);
  if (result.status !== 'success') {
    return { status: 'error', reason: 'invalid_dataset', available: 0 };
  }
  return {
    status: 'success',
    questions: result.questions.filter((question) => question.category === 'football' && question.subcategory === subcategory),
  };
}

export function getAvailableQuestionCount(subcategory: Subcategory, level: Level): number {
  const result = getQuestionsForSubcategory(subcategory);
  if (result.status === 'error') return 0;
  return result.questions.filter((question) => question.level === level).length;
}
