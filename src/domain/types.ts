/**
 * Mullie domain model.
 *
 * Three data families are kept strictly apart (master prompt §13):
 *   1. Source material   — Mistake (what the user captured)
 *   2. Generated content — Question (what the engine produced from a Mistake)
 *   3. Learning record   — QuestionAttempt, Mastery, ReviewSchedule, LearningSession
 *
 * Every Question points back to exactly one Mistake and one or more Concepts.
 * Every record carries `origin` so demo data can never be confused with real data.
 */

export type ISODate = string; // ISO-8601 timestamp
export type ID = string;

/** 'demo' records live only in src/data/demo and are never written to Firestore. */
export type DataOrigin = 'user' | 'demo';

// ─── User & onboarding ────────────────────────────────────────────────

export type LearnerType = 'high_school' | 'university' | 'exam_prep' | 'other';

export interface User {
  id: ID;
  displayName: string;
  learnerType: LearnerType;
  /** e.g. '수능', 'TOEIC', 'Intro to Statistics' */
  targets: string[];
  subjectIds: ID[];
  createdAt: ISODate;
  onboardedAt: ISODate | null;
  timezone: string;
  settings: UserSettings;
  progress: UserProgress;
  origin: DataOrigin;
}

export interface UserSettings {
  reduceMotion: 'system' | 'on' | 'off';
  sound: boolean;
  haptics: boolean;
  dailyReminder: { enabled: boolean; hour: number; minute: number };
}

export interface UserProgress {
  xp: number;
  level: number;
  streak: StreakState;
}

export interface StreakState {
  current: number;
  longest: number;
  /** Local calendar date (YYYY-MM-DD) of the last day with a completed session. */
  lastActiveDay: string | null;
  /** Freezes soften streak loss instead of punishing a missed day (§8). */
  freezes: number;
}

// ─── Subject & Concept (Knowledge Map) ─────────────────────────────────

/** Subjects the validation pipeline actually supports at launch (§2). */
export type SubjectSupport = 'supported' | 'coming_soon';

export interface Subject {
  id: ID; // e.g. 'statistics'
  name: { ko: string; en: string };
  support: SubjectSupport;
  /** Which server-side checker can re-compute answers for this subject. */
  verifier: 'sympy' | 'none';
}

export interface Concept {
  id: ID; // stable slug, e.g. 'statistics.poisson'
  subjectId: ID;
  name: { ko: string; en: string };
  parentId: ID | null;
  prerequisiteIds: ID[];
  relatedIds: ID[];
}

// ─── Mistake (source material) ────────────────────────────────────────

export type MistakeCause =
  | 'conceptual'
  | 'calculation'
  | 'formula'
  | 'reading'
  | 'logic'
  | 'memory'
  | 'careless';

export type CaptureSource = 'camera' | 'photo' | 'screenshot' | 'pdf' | 'text' | 'share';

export type MistakeStatus =
  | 'uploaded' // image stored, nothing analysed yet
  | 'analyzing'
  | 'needs_confirmation' // OCR done, waiting for the user to confirm (§4 step 1)
  | 'confirmed' // user confirmed → generation may start
  | 'ready' // at least one validated question exists
  | 'archived' // subject unsupported, or user archived it
  | 'failed';

export interface ExtractedField<T> {
  value: T;
  /** 0..1 — OCR/vision confidence. Below LOW_CONFIDENCE the UI asks the user to check. */
  confidence: number;
  editedByUser: boolean;
}

export interface Mistake {
  id: ID;
  userId: ID;
  source: CaptureSource;
  storagePaths: string[]; // Firebase Storage paths of originals
  status: MistakeStatus;
  subjectId: ID | null;
  conceptIds: ID[];
  prerequisiteConceptIds: ID[];
  problemType: string | null;
  difficulty: 1 | 2 | 3 | 4 | 5 | null;
  extracted: {
    problemText: ExtractedField<string>;
    correctAnswer: ExtractedField<string>;
    officialSolution: ExtractedField<string> | null;
    userAnswer: ExtractedField<string> | null;
    userWork: ExtractedField<string> | null;
  } | null;
  cause: {
    value: MistakeCause | null;
    /** 'estimated' when no user work was available — never presented as fact (§3). */
    certainty: 'confirmed' | 'estimated' | 'unknown';
    rationale: string | null;
  };
  overcome: boolean;
  createdAt: ISODate;
  confirmedAt: ISODate | null;
  origin: DataOrigin;
}

export const LOW_CONFIDENCE = 0.8;

// ─── Question (generated content) ─────────────────────────────────────

export type QuestionKind =
  | 'multiple_choice'
  | 'true_false'
  | 'fill_blank'
  | 'arrange_order'
  | 'find_mistake'
  | 'matching'
  | 'retry_original';

/** Role of the step inside a micro-learning ladder (§4 Micro-learning). */
export type LadderStep =
  | 'identify'
  | 'property'
  | 'formula'
  | 'spot_error'
  | 'compute'
  | 'apply';

interface QuestionBase {
  id: ID;
  mistakeId: ID;
  conceptIds: ID[];
  kind: QuestionKind;
  step: LadderStep;
  prompt: string;
  /** Short, one-or-two sentence explanation shown after answering. */
  explanation: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  estimatedSeconds: number;
  validation: ValidationRecord;
  status: 'active' | 'suspended' | 'retired';
  createdAt: ISODate;
  origin: DataOrigin;
}

export interface MultipleChoiceQ extends QuestionBase {
  kind: 'multiple_choice';
  choices: string[];
  answerIndex: number;
}
export interface TrueFalseQ extends QuestionBase {
  kind: 'true_false';
  statement: string;
  answer: boolean;
}
export interface FillBlankQ extends QuestionBase {
  kind: 'fill_blank';
  /** Text with exactly one `___` placeholder. */
  template: string;
  /** Tappable tokens — no keyboard needed for one-handed play. */
  options: string[];
  answer: string;
}
export interface ArrangeOrderQ extends QuestionBase {
  kind: 'arrange_order';
  /** Items in the correct order; the client shuffles. */
  items: string[];
}
export interface FindMistakeQ extends QuestionBase {
  kind: 'find_mistake';
  lines: string[];
  wrongLineIndex: number;
}
export interface MatchingQ extends QuestionBase {
  kind: 'matching';
  pairs: { left: string; right: string }[];
}
export interface RetryOriginalQ extends QuestionBase {
  kind: 'retry_original';
  choices: string[] | null; // null → self-graded reveal card
  answerIndex: number | null;
  answerText: string;
}

export type Question =
  | MultipleChoiceQ
  | TrueFalseQ
  | FillBlankQ
  | ArrangeOrderQ
  | FindMistakeQ
  | MatchingQ
  | RetryOriginalQ;

export type ValidationCheck =
  | 'schema'
  | 'recompute'
  | 'independent_solve'
  | 'single_answer'
  | 'source_consistency';

export interface ValidationRecord {
  passed: boolean;
  confidence: number; // 0..1
  checks: Partial<Record<ValidationCheck, 'pass' | 'fail' | 'skipped'>>;
  rejectReason: string | null;
  pipelineVersion: string;
}

// ─── Learning records ─────────────────────────────────────────────────

export type AnswerPayload =
  | { kind: 'choice'; index: number }
  | { kind: 'bool'; value: boolean }
  | { kind: 'token'; value: string }
  | { kind: 'order'; items: string[] }
  | { kind: 'line'; index: number }
  | { kind: 'pairs'; pairs: [string, string][] }
  | { kind: 'self_grade'; correct: boolean };

export interface QuestionAttempt {
  id: ID;
  userId: ID;
  questionId: ID;
  mistakeId: ID;
  conceptIds: ID[];
  sessionId: ID;
  answer: AnswerPayload;
  correct: boolean;
  responseMs: number;
  /** First time the user ever sees this question → counts toward "unseen accuracy". */
  firstExposure: boolean;
  answeredAt: ISODate;
}

export interface Mastery {
  userId: ID;
  conceptId: ID;
  /** 0..100 — an estimate, never a promise of exam performance (§5). */
  score: number;
  attempts: number;
  correct: number;
  /** Accuracy on questions seen for the first time — the main "real understanding" signal. */
  unseenAttempts: number;
  unseenCorrect: number;
  mistakeCount: number;
  avgResponseMs: number;
  lastReviewedAt: ISODate | null;
  state: 'new' | 'learning' | 'shaky' | 'solid' | 'mastered';
}

export interface ReviewSchedule {
  userId: ID;
  conceptId: ID;
  /** Index into REVIEW_LADDER_DAYS. */
  stage: number;
  /** Multiplier ≥ 1 that grows when the user keeps succeeding. */
  ease: number;
  dueAt: ISODate;
  lapses: number;
}

export type GameMode = 'daily_mission' | 'speed_run' | 'revenge' | 'memory_check' | 'boss';

export interface LearningSession {
  id: ID;
  userId: ID;
  mode: GameMode;
  questionIds: ID[];
  startedAt: ISODate;
  endedAt: ISODate | null;
  xpEarned: number;
  correctCount: number;
  bestCombo: number;
  overcomeConceptIds: ID[];
}

// ─── Game layer ───────────────────────────────────────────────────────

export interface Character {
  userId: ID;
  name: 'Mullie';
  level: number;
  equipped: { hat: ID | null; outfit: ID | null; accessory: ID | null };
}

export interface InventoryItem {
  itemId: ID;
  acquiredAt: ISODate;
  source: 'level_up' | 'achievement' | 'boss' | 'mission' | 'purchase';
}

export interface Achievement {
  id: ID;
  unlockedAt: ISODate | null;
  progress: number;
  goal: number;
}

export interface Reward {
  kind: 'xp' | 'item' | 'streak_freeze' | 'badge';
  amount: number;
  itemId?: ID;
  reason: string;
}
