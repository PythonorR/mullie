import { demoRepo } from './demoRepo';
import { firebaseConfigured } from './firebase';
import { firebaseRepo } from './firebaseRepo';
import type { MullieRepo } from './repository';

/**
 * Demo mode is opt-in and loud: a banner is shown on every screen while it is on.
 * A production build without Firebase config fails fast instead of silently
 * falling back to fake data.
 */
export const DEMO_MODE = process.env.EXPO_PUBLIC_MULLIE_DEMO === '1';

if (!DEMO_MODE && !firebaseConfigured && !__DEV__) {
  throw new Error('Firebase is not configured. Set EXPO_PUBLIC_FIREBASE_* or run with EXPO_PUBLIC_MULLIE_DEMO=1.');
}

export const repo: MullieRepo = DEMO_MODE || !firebaseConfigured ? demoRepo : firebaseRepo;

export type * from './repository';
