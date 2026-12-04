export type Level = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface CategoryPath {
  category_l1: string;
  category_l2: string;
  category_l3: string;
}

export interface CanonicalLevelKey extends CategoryPath {
  level: Level;
}

export interface Question extends CanonicalLevelKey {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  shuffleOptions?: boolean;
  explanation?: string;
}

export type QuestionFilter = CanonicalLevelKey;

export interface ValidationIssue {
  index: number;
  field: string;
  reason: string;
}

export type QuestionValidationResult =
  | { status: 'success'; questions: Question[] }
  | { status: 'empty'; questions: [] }
  | { status: 'error'; issues: ValidationIssue[] };
