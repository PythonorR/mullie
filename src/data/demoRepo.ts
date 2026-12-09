/**
 * ⚠️ DEMO REPOSITORY — in-memory only, enabled by EXPO_PUBLIC_MULLIE_DEMO=1.
 * Mirrors the server logic with the same domain functions so screens behave
 * identically, but nothing here ever touches Firebase.
 */
import type { Mastery, Mistake, Question, ReviewSchedule, Subject, User } from '../domain/types';
import { grade } from '../domain/grading';
import { applyAttempt, emptyMastery } from '../domain/mastery';
import { initialSchedule, nextSchedule } from '../domain/scheduler';
import { planDailyMission } from '../domain/session';
import { levelFromXp, localDay, updateStreak, xpForAnswer, XP } from '../domain/gamification';
import { DEMO_CONCEPTS, DEMO_MISTAKE, DEMO_QUESTIONS } from './demo/demoContent';
import type { MullieRepo, SessionResult } from './repository';

const SUBJECTS: Subject[] = [
  { id: 'math', name: { ko: '수학', en: 'Math' }, support: 'supported', verifier: 'sympy' },
  { id: 'statistics', name: { ko: '확률과 통계', en: 'Statistics' }, support: 'supported', verifier: 'sympy' },
  { id: 'physics', name: { ko: '물리', en: 'Physics' }, support: 'coming_soon', verifier: 'none' },
  { id: 'english', name: { ko: '영어', en: 'English' }, support: 'coming_soon', verifier: 'none' },
];

const db = {
  user: null as User | null,
  mistakes: [] as Mistake[],
  questions: [] as Question[],
  mastery: new Map<string, Mastery>(),
  schedules: new Map<string, ReviewSchedule>(),
  watchers: new Map<string, Set<(m: Mistake) => void>>(),
  seen: new Set<string>(),
};

const emit = (m: Mistake) => db.watchers.get(m.id)?.forEach((cb) => cb({ ...m }));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const demoRepo: MullieRepo = {
  mode: 'demo',
  async ensureSession() {
    return { userId: 'demo-user' };
  },
  async getUser() {
    return db.user;
  },
  async completeOnboarding(a) {
    const now = new Date().toISOString();
    db.user = {
      id: 'demo-user',
      ...a,
      createdAt: now,
      onboardedAt: now,
      timezone: 'Asia/Seoul',
      settings: { reduceMotion: 'system', sound: true, haptics: true, dailyReminder: { enabled: false, hour: 20, minute: 0 } },
      progress: { xp: 0, level: 1, streak: { current: 0, longest: 0, lastActiveDay: null, freezes: 0 } },
      origin: 'demo',
    };
    return db.user;
  },
  async listSubjects() {
    return SUBJECTS;
  },
  async listConcepts(subjectId) {
    return DEMO_CONCEPTS.filter((c) => !subjectId || c.subjectId === subjectId);
  },
  async home(now) {
    if (!db.user) throw new Error('no user');
    return {
      user: db.user,
      hasMistakes: db.mistakes.length > 0,
      pendingMistakes: db.mistakes.filter((m) => m.status !== 'ready' && m.status !== 'archived').length,
      mission: planDailyMission({
        now,
        questions: db.questions,
        schedules: [...db.schedules.values()],
        mastery: [...db.mastery.values()],
        recentCorrectIds: new Set(),
      }),
      todayDone: db.user.progress.streak.lastActiveDay === localDay(now),
    };
  },
  async listMistakes() {
    return [...db.mistakes];
  },
  async listMastery() {
    return [...db.mastery.values()];
  },
  async listSchedules() {
    return [...db.schedules.values()];
  },
  async questionsForMistake(id) {
    return db.questions.filter((q) => q.mistakeId === id);
  },
  async questionsForMode(mode, now) {
    if (mode === 'revenge') return db.questions.filter((q) => db.mastery.get(q.conceptIds[0])?.mistakeCount);
    return (await this.home(now)).mission;
  },

  async captureMistake({ source }) {
    const m: Mistake = {
      ...DEMO_MISTAKE,
      id: `demo-${Date.now()}`,
      source,
      status: 'analyzing',
      extracted: null,
      createdAt: new Date().toISOString(),
      confirmedAt: null,
    };
    db.mistakes.unshift(m);
    // Simulated analysis: OCR → needs_confirmation.
    void (async () => {
      await wait(1400);
      Object.assign(m, { status: 'needs_confirmation', extracted: DEMO_MISTAKE.extracted });
      emit(m);
    })();
    return { ...m };
  },
  watchMistake(id, cb) {
    if (!db.watchers.has(id)) db.watchers.set(id, new Set());
    db.watchers.get(id)!.add(cb);
    return () => db.watchers.get(id)?.delete(cb);
  },
  async confirmMistake(id, c) {
    const m = db.mistakes.find((x) => x.id === id);
    if (!m) return;
    m.status = 'confirmed';
    m.confirmedAt = new Date().toISOString();
    m.conceptIds = c.conceptIds;
    emit(m);
    // §4 "생성 대기 시간 처리": the retry-original card is ready immediately…
    const retry: Question = {
      ...DEMO_QUESTIONS[0],
      id: `${id}-retry`,
      mistakeId: id,
      kind: 'retry_original',
      step: 'identify',
      prompt: c.problemText,
      choices: null,
      answerIndex: null,
      answerText: c.correctAnswer,
      explanation: '틀렸던 문제를 다시 풀어봤어요. 이제 하나씩 쪼개서 연습해요.',
      estimatedSeconds: 60,
    };
    db.questions.push(retry);
    // …and validated variants stream in afterwards.
    await wait(800);
    db.questions.push(...DEMO_QUESTIONS.map((q) => ({ ...q, id: `${id}-${q.id}`, mistakeId: id })));
    for (const cid of new Set(db.questions.flatMap((q) => q.conceptIds))) {
      if (!db.schedules.has(cid)) db.schedules.set(cid, initialSchedule('demo-user', cid, new Date()));
    }
    m.status = 'ready';
    emit(m);
  },
  async deleteMistake(id) {
    db.mistakes = db.mistakes.filter((m) => m.id !== id);
    db.questions = db.questions.filter((q) => q.mistakeId !== id);
  },

  async submitSession({ attempts }) {
    if (!db.user) throw new Error('no user');
    const now = new Date();
    let xp = 0;
    let combo = 0;
    let best = 0;
    let correctCount = 0;
    const before = new Map([...db.mastery].map(([k, v]) => [k, v.state]));

    for (const a of attempts) {
      const q = db.questions.find((x) => x.id === a.questionId);
      if (!q) continue;
      const ok = grade(q, a.answer);
      const firstExposure = !db.seen.has(q.id);
      db.seen.add(q.id);
      combo = ok ? combo + 1 : 0;
      best = Math.max(best, combo);
      correctCount += ok ? 1 : 0;
      xp += xpForAnswer({ correct: ok, combo, firstExposure });
      for (const cid of q.conceptIds) {
        const m = db.mastery.get(cid) ?? emptyMastery('demo-user', cid);
        db.mastery.set(cid, applyAttempt(m, { correct: ok, firstExposure, responseMs: a.responseMs, estimatedMs: q.estimatedSeconds * 1000, at: now }));
        const s = db.schedules.get(cid) ?? initialSchedule('demo-user', cid, now);
        db.schedules.set(cid, nextSchedule(s, { correct: ok, slow: a.responseMs > q.estimatedSeconds * 2000 }, now));
      }
    }
    const overcome = [...db.mastery.values()]
      .filter((m) => m.mistakeCount > 0 && (m.state === 'solid' || m.state === 'mastered') && before.get(m.conceptId) !== m.state)
      .map((m) => m.conceptId);
    xp += XP.sessionComplete + overcome.length * XP.mistakeOvercome;

    const p = db.user.progress;
    const prevLevel = levelFromXp(p.xp).level;
    p.xp += xp;
    p.level = levelFromXp(p.xp).level;
    p.streak = updateStreak(p.streak, localDay(now)).streak;

    const r: SessionResult = {
      xpEarned: xp,
      totalXp: p.xp,
      level: p.level,
      leveledUp: p.level > prevLevel,
      streak: p.streak,
      correctCount,
      total: attempts.length,
      bestCombo: best,
      overcomeConceptIds: overcome,
    };
    return r;
  },
  async reportQuestion(id) {
    const q = db.questions.find((x) => x.id === id);
    if (q) q.status = 'suspended';
  },
  async deleteAllMyData() {
    db.user = null;
    db.mistakes = [];
    db.questions = [];
    db.mastery.clear();
    db.schedules.clear();
  },
};
