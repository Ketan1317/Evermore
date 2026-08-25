export type Difficulty =
  | "EASY"
  | "MEDIUM"
  | "HARD";

export interface TestCase {
  input: string;
  output: string;
  hidden: boolean;
}

export interface ProblemExample {
  input: string;
  output: string;
  explanation?: string;
}

export interface CreateProblemInput {
  title: string;
  slug: string;
  description: string;
  difficulty: Difficulty;

  inputFormat?: string;
  outputFormat?: string;
  constraints?: string;

  examples?: ProblemExample[];

  testCases: TestCase[];

  starterCode?: Record<string, string>;

  supportedLanguages: string[];
}