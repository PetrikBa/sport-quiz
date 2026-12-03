export type Category = string;

export type Subcategory =
  | 'current'
  | '2010-2020'
  | 'europe'
  | 'usa'
  | 'south-america';

export type Level = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface Question {
  id: string;
  category: Category;
  subcategory: Subcategory;
  level: Level;
  question: string;
  options: string[];
  correctIndex: number;
  shuffleOptions?: boolean;
  explanation?: string;
}

export interface QuestionFilter {
  category: Category;
  subcategory: Subcategory;
  level: Level;
}

export interface ValidationIssue {
  index: number;
  field: string;
  reason: string;
}

export type QuestionValidationResult =
  | { status: 'success'; questions: Question[] }
  | { status: 'empty'; questions: [] }
  | { status: 'error'; issues: ValidationIssue[] };
