import { signInAnonymously } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
  type DocumentData,
  type Query,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { ref, uploadBytes } from 'firebase/storage';
import type { Concept, Mastery, Mistake, Question, ReviewSchedule, Subject, User } from '../domain/types';
import { planDailyMission } from '../domain/session';
import { localDay } from '../domain/gamification';
import { fb } from './firebase';
import type { MullieRepo, SessionResult } from './repository';

/**
 * Firestore layout (see docs/03-data-model.md):
 *   users/{uid}                       User           client: create + onboarding fields only
 *   users/{uid}/mistakes/{id}         Mistake        client: create; status changes via functions
 *   users/{uid}/questions/{id}        Question       functions only
 *   users/{uid}/attempts/{id}         QuestionAttempt functions only
 *   users/{uid}/mastery/{conceptId}   Mastery        functions only
 *   users/{uid}/schedules/{conceptId} ReviewSchedule functions only
 *   users/{uid}/sessions/{id}         LearningSession functions only
 *   subjects/{id}, concepts/{id}      catalogue      read-only
 */

const uid = () => {
  const u = fb().auth.currentUser;
  if (!u) throw new Error('not signed in');
  return u.uid;
};
const userCol = (name: string) => collection(fb().db, 'users', uid(), name);
const all = async <T>(q: Query<DocumentData>) => (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }) as T);

function assertNotDemo(x: { origin?: string }) {
  if (x.origin === 'demo') throw new Error('Refusing to write demo data to Firestore');
}

export const firebaseRepo: MullieRepo = {
  mode: 'firebase',

  async ensureSession() {
    const { auth } = fb();
    if (!auth.currentUser) await signInAnonymously(auth);
    return { userId: auth.currentUser!.uid };
  },

  async getUser() {
    const snap = await getDoc(doc(fb().db, 'users', uid()));
    return snap.exists() ? ({ id: snap.id, ...snap.data() } as User) : null;
  },

  async completeOnboarding(a) {
    const now = new Date().toISOString();
    const user: User = {
      id: uid(),
      displayName: a.displayName,
      learnerType: a.learnerType,
      targets: a.targets,
      subjectIds: a.subjectIds,
      createdAt: now,
      onboardedAt: now,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      settings: { reduceMotion: 'system', sound: true, haptics: true, dailyReminder: { enabled: false, hour: 20, minute: 0 } },
      progress: { xp: 0, level: 1, streak: { current: 0, longest: 0, lastActiveDay: null, freezes: 0 } },
      origin: 'user',
    };
    assertNotDemo(user);
    // Security rules only allow these fields from the client; progress is server-owned after creation.
    await setDoc(doc(fb().db, 'users', user.id), user, { merge: true });
    return user;
  },

  async listSubjects() {
    return all<Subject>(collection(fb().db, 'subjects'));
  },
  async listConcepts(subjectId) {
    const c = collection(fb().db, 'concepts');
    return all<Concept>(subjectId ? query(c, where('subjectId', '==', subjectId)) : c);
  },

  async home(now) {
    const [user, mistakes, questions, schedules, mastery] = await Promise.all([
      this.getUser(),
      this.listMistakes(),
      all<Question>(query(userCol('questions'), where('status', '==', 'active'))),
      this.listSchedules(),
      this.listMastery(),
    ]);
    if (!user) throw new Error('no user');
    const recent = await all<{ questionId: string; correct: boolean }>(
      query(userCol('attempts'), where('answeredAt', '>=', new Date(now.getTime() - 86_400_000).toISOString())),
    );
    const mission = planDailyMission({
      now,
      questions,
      schedules,
      mastery,
      recentCorrectIds: new Set(recent.filter((r) => r.correct).map((r) => r.questionId)),
    });
    return {
      user,
      hasMistakes: mistakes.length > 0,
      pendingMistakes: mistakes.filter((m) => ['uploaded', 'analyzing', 'needs_confirmation', 'confirmed'].includes(m.status)).length,
      mission,
      todayDone: user.progress.streak.lastActiveDay === localDay(now),
    };
  },

  async listMistakes() {
    return all<Mistake>(query(userCol('mistakes'), orderBy('createdAt', 'desc')));
  },
  async listMastery() {
    return all<Mastery>(userCol('mastery'));
  },
  async listSchedules() {
    return all<ReviewSchedule>(userCol('schedules'));
  },
  async questionsForMistake(mistakeId) {
    return all<Question>(query(userCol('questions'), where('mistakeId', '==', mistakeId), where('status', '==', 'active')));
  },
  async questionsForMode(mode, now) {
    if (mode === 'daily_mission') return (await this.home(now)).mission;
    const res = await httpsCallable<{ mode: string }, { questions: Question[] }>(fb().functions, 'build_session')({ mode });
    return res.data.questions;
  },

  async captureMistake({ uris, source, text }) {
    const id = doc(userCol('mistakes')).id;
    const paths: string[] = [];
    for (const [i, uri] of uris.entries()) {
      const blob = await (await fetch(uri)).blob();
      const path = `users/${uid()}/mistakes/${id}/${i}`;
      await uploadBytes(ref(fb().storage, path), blob);
      paths.push(path);
    }
    const mistake: Mistake = {
      id,
      userId: uid(),
      source,
      storagePaths: paths,
      status: 'uploaded',
      subjectId: null,
      conceptIds: [],
      prerequisiteConceptIds: [],
      problemType: null,
      difficulty: null,
      extracted: text
        ? {
            problemText: { value: text, confidence: 1, editedByUser: true },
            correctAnswer: { value: '', confidence: 0, editedByUser: false },
            officialSolution: null,
            userAnswer: null,
            userWork: null,
          }
        : null,
      cause: { value: null, certainty: 'unknown', rationale: null },
      overcome: false,
      createdAt: new Date().toISOString(),
      confirmedAt: null,
      origin: 'user',
    };
    await setDoc(doc(userCol('mistakes'), id), mistake); // → onMistakeCreated (analysis) fires server-side
    return mistake;
  },

  watchMistake(id, cb) {
    return onSnapshot(doc(userCol('mistakes'), id), (s) => s.exists() && cb({ id: s.id, ...s.data() } as Mistake));
  },

  async confirmMistake(id, c) {
    await httpsCallable(fb().functions, 'confirm_mistake')({ mistakeId: id, ...c });
  },

  async deleteMistake(id) {
    await httpsCallable(fb().functions, 'delete_mistake')({ mistakeId: id });
  },

  async submitSession(input) {
    const res = await httpsCallable<typeof input & { localDay: string }, SessionResult>(fb().functions, 'submit_session')({
      ...input,
      localDay: localDay(new Date()),
    });
    return res.data;
  },

  async reportQuestion(questionId, reason) {
    await httpsCallable(fb().functions, 'report_question')({ questionId, reason });
  },

  async deleteAllMyData() {
    await httpsCallable(fb().functions, 'delete_my_data')({});
  },
};
