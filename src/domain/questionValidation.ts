import type {
  Level,
  Question,
  QuestionFilter,
  QuestionValidationResult,
  Subcategory,
  ValidationIssue,
} from './question.ts';

const SUBCATEGORIES: readonly Subcategory[] = [
  'current',
  '2010-2020',
  'europe',
  'usa',
  'south-america',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isLevel(value: unknown): value is Level {
  return Number.isInteger(value) && typeof value === 'number' && value >= 1 && value <= 10;
}

function isSubcategory(value: unknown): value is Subcategory {
  return typeof value === 'string' && SUBCATEGORIES.includes(value as Subcategory);
}

function validateQuestion(value: unknown, index: number): ValidationIssue[] {
  if (!isRecord(value)) {
    return [{ index, field: 'item', reason: 'Expected a non-null object.' }];
  }

  const issues: ValidationIssue[] = [];
  for (const field of ['id', 'category', 'subcategory', 'question'] as const) {
    if (!isNonEmptyString(value[field])) {
      issues.push({ index, field, reason: 'Expected a non-empty string.' });
    }
  }
  if (isNonEmptyString(value.subcategory) && !isSubcategory(value.subcategory)) {
    issues.push({ index, field: 'subcategory', reason: 'Unsupported subcategory.' });
  }
  if (!isLevel(value.level)) {
    issues.push({ index, field: 'level', reason: 'Expected an integer from 1 to 10.' });
  }
  if (!Array.isArray(value.options) || value.options.length < 2 || value.options.length > 6) {
    issues.push({ index, field: 'options', reason: 'Expected an array containing 2 to 6 options.' });
  } else {
    value.options.forEach((option: unknown, optionIndex: number) => {
      if (!isNonEmptyString(option)) {
        issues.push({ index, field: `options[${optionIndex}]`, reason: 'Expected a non-empty string.' });
      }
    });
  }
  if (
    !Number.isInteger(value.correctIndex) ||
    typeof value.correctIndex !== 'number' ||
    !Array.isArray(value.options) ||
    value.correctIndex < 0 ||
    value.correctIndex >= value.options.length
  ) {
    issues.push({ index, field: 'correctIndex', reason: 'Expected an integer index within options.' });
  }
  if ('explanation' in value && typeof value.explanation !== 'string') {
    issues.push({ index, field: 'explanation', reason: 'Expected a string when provided.' });
  }
  if ('shuffleOptions' in value && typeof value.shuffleOptions !== 'boolean') {
    issues.push({ index, field: 'shuffleOptions', reason: 'Expected a boolean when provided.' });
  }
  return issues;
}

export function validateQuestionDataset(input: unknown): QuestionValidationResult {
  if (!Array.isArray(input) || input.length === 0) {
    return {
      status: 'error',
      issues: [{ index: -1, field: 'dataset', reason: 'Expected a non-empty array.' }],
    };
  }

  const issues = input.flatMap((item: unknown, index: number) => validateQuestion(item, index));
  const seenIds = new Map<string, number>();
  input.forEach((item: unknown, index: number) => {
    if (!isRecord(item) || !isNonEmptyString(item.id)) return;
    const firstIndex = seenIds.get(item.id);
    if (firstIndex !== undefined) {
      issues.push({ index, field: 'id', reason: `Duplicate id; first used at index ${firstIndex}.` });
    } else {
      seenIds.set(item.id, index);
    }
  });

  if (issues.length > 0) return { status: 'error', issues };
  return { status: 'success', questions: input as Question[] };
}

function validateFilter(filter: unknown): ValidationIssue[] {
  if (!isRecord(filter)) {
    return [{ index: -1, field: 'filter', reason: 'Expected a filter object.' }];
  }
  const issues: ValidationIssue[] = [];
  if (!isNonEmptyString(filter.category)) {
    issues.push({ index: -1, field: 'filter.category', reason: 'Expected a non-empty string.' });
  }
  if (!isSubcategory(filter.subcategory)) {
    issues.push({ index: -1, field: 'filter.subcategory', reason: 'Unsupported subcategory.' });
  }
  if (!isLevel(filter.level)) {
    issues.push({ index: -1, field: 'filter.level', reason: 'Expected an integer from 1 to 10.' });
  }
  return issues;
}

export function filterQuestions(
  questions: readonly Question[],
  filter: QuestionFilter,
): QuestionValidationResult {
  const filterIssues = validateFilter(filter);
  if (filterIssues.length > 0) return { status: 'error', issues: filterIssues };
  const matches = questions.filter(
    (question) =>
      question.category === filter.category &&
      question.subcategory === filter.subcategory &&
      question.level === filter.level,
  );
  return matches.length === 0 ? { status: 'empty', questions: [] } : { status: 'success', questions: matches };
}

export function validateAndFilterQuestions(
  input: unknown,
  filter: unknown,
): QuestionValidationResult {
  const datasetResult = validateQuestionDataset(input);
  if (datasetResult.status !== 'success') return datasetResult;
  const filterIssues = validateFilter(filter);
  if (filterIssues.length > 0) return { status: 'error', issues: filterIssues };
  return filterQuestions(datasetResult.questions, filter as QuestionFilter);
}
