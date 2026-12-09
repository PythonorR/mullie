import * as Haptics from 'expo-haptics';
import { useSettings } from '../state/settings';

/**
 * One place for tactile/sound feedback so user settings are always respected (§10).
 * Sound effects are wired through `playSfx`; assets are added in Phase 1 polish.
 */
export const feedback = {
  tap() {
    if (useSettings.getState().haptics) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  },
  correct() {
    if (useSettings.getState().haptics) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    playSfx('correct');
  },
  retry() {
    // Deliberately soft: a light tap, not the "error" buzz. A wrong answer is not a failure.
    if (useSettings.getState().haptics) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(() => {});
    playSfx('retry');
  },
  celebrate() {
    if (useSettings.getState().haptics) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    playSfx('celebrate');
  },
};

type Sfx = 'correct' | 'retry' | 'celebrate';
function playSfx(_name: Sfx) {
  if (!useSettings.getState().sound) return;
  // TODO(phase1-polish): load short .m4a cues with expo-audio once sound assets exist.
}
