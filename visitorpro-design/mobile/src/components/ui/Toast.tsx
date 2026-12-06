import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '@/theme';

import { Icon } from './Icon';
import { Text } from './Text';

export type ToastKind = 'success' | 'warning';

type ToastState = { id: number; text: string; kind: ToastKind } | null;

type ToastApi = { show: (text: string, kind?: ToastKind) => void; hide: () => void };

const ToastContext = createContext<ToastApi | null>(null);

/** Matches the canvas flash(): visible for 2.8 seconds. */
export const TOAST_DURATION_MS = 2800;

/** Presentational toast: ink pill with a green check (success) or amber triangle (warning). */
export function ToastView({ text, kind }: { text: string; kind: ToastKind }) {
  return (
    <View style={styles.toast} accessibilityRole="alert" accessibilityLiveRegion="polite" testID={`toast-${kind}`}>
      <Icon name={kind === 'success' ? 'check' : 'warning'} size={18} color={kind === 'success' ? 'successBright' : 'warningBright'} />
      <Text variant="bodySmall" weight="bold" color="white" style={styles.text}>
        {text}
      </Text>
    </View>
  );
}

export function ToastProvider({ children, bottomOffset = 104 }: { children: ReactNode; bottomOffset?: number }) {
  const [toast, setToast] = useState<ToastState>(null);
  const [anim] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    Animated.timing(anim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setToast(null));
  }, [anim]);

  const show = useCallback(
    (text: string, kind: ToastKind = 'success') => {
      if (timer.current) clearTimeout(timer.current);
      setToast({ id: Date.now(), text, kind });
      anim.setValue(0);
      Animated.timing(anim, { toValue: 1, duration: 260, useNativeDriver: true }).start();
      AccessibilityInfo.announceForAccessibility(text);
      timer.current = setTimeout(hide, TOAST_DURATION_MS);
    },
    [anim, hide],
  );

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const api = useMemo(() => ({ show, hide }), [show, hide]);
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.host, { bottom: bottomOffset, opacity: anim, transform: [{ translateY }] }]}
        >
          <ToastView key={toast.id} text={toast.text} kind={toast.kind} />
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: spacing.screen, right: spacing.screen, alignItems: 'center', zIndex: 60 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.ink,
    borderRadius: radius.input,
    paddingVertical: 13,
    paddingHorizontal: 20,
    maxWidth: '100%',
  },
  text: { flexShrink: 1 },
});
