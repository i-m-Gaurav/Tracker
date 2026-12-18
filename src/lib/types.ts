export type Srs = {
  /** Days until recall probability drops to 90%. */
  stability: number;
  /** 1 (easy) to 10 (hard). */
  difficulty: number;
  due: string;
  lastReview: string;
  reps: number;
  lapses: number;
};

export type Topic = {
  id: string;
  chapterId: string;
  sectionId: string;
  title: string;
  order: number;
  done: boolean;
  completedAt: string | null;
  notes: string;
  srs: Srs | null;
};

export type Resource = { id: string; title: string; url: string };

export type Section = {
  id: string;
  chapterId: string;
  title: string;
  order: number;
  resources: Resource[];
};

export type Chapter = { id: string; title: string; order: number };

export type Syllabus = { chapters: Chapter[]; sections: Section[]; topics: Topic[] };

export type Settings = { dailyGoal: number; timezone: string; quizSize: number };

/** Per-day activity counts, keyed by YYYY-MM-DD in the learner's timezone. */
export type Activity = Record<string, { study: number; review: number }>;

export type Rating = 1 | 2 | 3 | 4;

export type QuizQuestion = {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

export type QuizItem = {
  topicId: string;
  title: string;
  sectionTitle: string;
  chapterTitle: string;
  notes: string;
  resources: Resource[];
  learnedDaysAgo: number;
  srs: Srs;
  question: QuizQuestion | null;
};
