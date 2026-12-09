import type {
  AnswerPayload,
  CaptureSource,
  Concept,
  GameMode,
  LearnerType,
  Mastery,
  Mistake,
  Question,
  ReviewSchedule,
  StreakState,
  Subject,
  User,
} from '../domain/types';

/**
 * The only door between screens and data. Two implementations:
 *   - firebaseRepo — real users, Firestore + Storage + Cloud Functions
 *   - demoRepo     — in-memory, seeded from src/data/demo (design review only)
 * Screens never import Firebase or demo content directly.
 */

export interface OnboardingAnswers {
  displayName: string;
  learnerType: LearnerType;
  targets: string[];
  subjectIds: string[];
}

export interface AttemptDraft {
  questionId: string;
  answer: AnswerPayload;
  responseMs: number;
}

export interface SessionResult {
  xpEarned: number;
  totalXp: number;
  level: number;
  leveledUp: boolean;
  streak: StreakState;
  correctCount: number;
  total: number;
  bestCombo: number;
  overcomeConceptIds: string[];
}

export interface MistakeConfirmation {
  problemText: string;
  correctAnswer: string;
  userAnswer: string | null;
  userWork: string | null;
  subjectId: string;
  conceptIds: string[];
}

export interface HomeSnapshot {
  user: User;
  hasMistakes: boolean;
  /** Mistakes still being analysed/generated — Home shows them as "준비 중". */
  pendingMistakes: number;
  mission: Question[];
  todayDone: boolean;
}

export interface MullieRepo {
  readonly mode: 'firebase' | 'demo';

  /** Signs in (anonymously first; account linking happens in Profile). */
  ensureSession(): Promise<{ userId: string }>;
  getUser(): Promise<User | null>;
  completeOnboarding(a: OnboardingAnswers): Promise<User>;

  listSubjects(): Promise<Subject[]>;
  listConcepts(subjectId?: string): Promise<Concept[]>;

  home(now: Date): Promise<HomeSnapshot>;
  listMistakes(): Promise<Mistake[]>;
  listMastery(): Promise<Mastery[]>;
  listSchedules(): Promise<ReviewSchedule[]>;
  questionsForMistake(mistakeId: string): Promise<Question[]>;
  questionsForMode(mode: GameMode, now: Date): Promise<Question[]>;

  /** Upload originals and create the Mistake; analysis starts server-side. */
  captureMistake(input: { uris: string[]; source: CaptureSource; text?: string }): Promise<Mistake>;
  watchMistake(id: string, cb: (m: Mistake) => void): () => void;
  /** User-confirmed OCR. Nothing is generated from unconfirmed input (§4 step 1). */
  confirmMistake(id: string, c: MistakeConfirmation): Promise<void>;
  deleteMistake(id: string): Promise<void>;

  /** Server re-grades, awards XP, updates mastery + schedule. Returns authoritative totals. */
  submitSession(input: { mode: GameMode; startedAt: string; attempts: AttemptDraft[] }): Promise<SessionResult>;
  reportQuestion(questionId: string, reason: string): Promise<void>;

  deleteAllMyData(): Promise<void>;
}
