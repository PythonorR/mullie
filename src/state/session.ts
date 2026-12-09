import { create } from 'zustand';
import type { SessionResult } from '../data';

/** Hands the authoritative server result from the Learning screen to Session Complete. */
export const useLastResult = create<{ result: SessionResult | null; set: (r: SessionResult | null) => void }>((set) => ({
  result: null,
  set: (result) => set({ result }),
}));
