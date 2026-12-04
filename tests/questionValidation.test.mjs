import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { filterQuestions, validateAndFilterQuestions, validateQuestionDataset } from '../src/domain/questionValidation.ts';

const question = {
  id: 'q-1',
  category_l1: 'football',
  category_l2: 'europe',
  category_l3: 'current-league',
  level: 1,
  question: 'Which country won UEFA Euro 2020?',
  options: ['Italy', 'England', 'France', 'Spain'],
  correctIndex: 0,
};

describe('validateQuestionDataset', () => {
  it('accepts valid question data', () => {
    assert.deepEqual(validateQuestionDataset([question]), { status: 'success', questions: [question] });
  });

  it('accepts the optional shuffleOptions flag and rejects non-boolean values', () => {
    assert.equal(validateQuestionDataset([{ ...question, shuffleOptions: false }]).status, 'success');
    const invalid = validateQuestionDataset([{ ...question, shuffleOptions: 'false' }]);
    assert.equal(invalid.status, 'error');
    if (invalid.status === 'error') assert.ok(invalid.issues.some((issue) => issue.field === 'shuffleOptions'));
  });

  it('reports missing and invalid fields with item indices', () => {
    const result = validateQuestionDataset([{ ...question, id: '', level: 11, options: ['ok', '  '], correctIndex: 2 }]);
    assert.equal(result.status, 'error');
    if (result.status !== 'error') return;
    assert.ok(result.issues.some((issue) => issue.index === 0 && issue.field === 'id'));
    assert.ok(result.issues.some((issue) => issue.index === 0 && issue.field === 'level'));
    assert.ok(result.issues.some((issue) => issue.index === 0 && issue.field === 'options[1]'));
    assert.ok(result.issues.some((issue) => issue.index === 0 && issue.field === 'correctIndex'));
  });

  it('rejects duplicate ids', () => {
    const result = validateQuestionDataset([question, { ...question }]);
    assert.equal(result.status, 'error');
    if (result.status === 'error') {
      assert.ok(result.issues.some((issue) => issue.index === 1 && issue.field === 'id' && issue.reason.includes('Duplicate')));
    }
  });

  it('rejects null, non-array, and empty input', () => {
    for (const input of [null, {}, []]) {
      assert.equal(validateQuestionDataset(input).status, 'error');
    }
    assert.equal(validateQuestionDataset([null]).status, 'error');
  });
});

describe('question filtering', () => {
  it('returns questions matching the canonical three-level path and level', () => {
    assert.deepEqual(filterQuestions([question], {
      category_l1: 'football', category_l2: 'europe', category_l3: 'current-league', level: 1,
    }), { status: 'success', questions: [question] });
  });

  it('returns empty when a valid filter has no matches', () => {
    assert.deepEqual(validateAndFilterQuestions([question], {
      category_l1: 'football', category_l2: 'usa', category_l3: 'league', level: 1,
    }), { status: 'empty', questions: [] });
  });

  it('returns error for invalid filters', () => {
    assert.equal(validateAndFilterQuestions([question], {
      category_l1: '', category_l2: 'invalid', category_l3: 'league', level: 0,
    }).status, 'error');
  });
});
