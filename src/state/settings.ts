import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useReducedMotion } from 'react-native-reanimated';

interface SettingsState {
  reduceMotion: 'system' | 'on' | 'off';
  sound: boolean;
  haptics: boolean;
  set: (patch: Partial<Omit<SettingsState, 'set'>>) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      reduceMotion: 'system',
      sound: true,
      haptics: true,
      set: (patch) => set(patch),
    }),
    { name: 'mullie.settings', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** True when animations should be minimised — honours both the OS and the in-app toggle. */
export function useCalmMotion(): boolean {
  const system = useReducedMotion();
  const pref = useSettings((s) => s.reduceMotion);
  return pref === 'on' || (pref === 'system' && system);
}
