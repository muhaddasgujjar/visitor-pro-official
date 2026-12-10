/**
 * Light touch feedback. A phone without a haptic engine (or a test) just does nothing: feedback must
 * never break an action.
 */
import * as Haptics from 'expo-haptics';

const quiet = (p: Promise<void>) => void p.catch(() => undefined);

export const haptic = {
  /** A choice changed (tabs, toggles). */
  select: () => quiet(Haptics.selectionAsync()),
  /** A button press that starts something. */
  tap: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  success: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  error: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
