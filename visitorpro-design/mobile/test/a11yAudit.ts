import { screen } from '@testing-library/react-native';
import { computeAccessibleName, getRole, isAccessibilityElement, isHiddenFromAccessibility } from '@testing-library/react-native/dist/helpers/accessibility';
import { StyleSheet } from 'react-native';
import type { TestInstance } from 'test-renderer';

/** Smallest touch target (PRD: 44 points), counting hitSlop. */
const MIN_TARGET = 44;

function describeNode(n: TestInstance): string {
  return String(n.props.testID ?? n.props.accessibilityLabel ?? computeAccessibleName(n) ?? n.type);
}

function slop(n: TestInstance): number {
  const h = n.props.hitSlop as number | { top?: number; bottom?: number } | undefined;
  if (typeof h === 'number') return h * 2;
  return (h?.top ?? 0) + (h?.bottom ?? 0);
}

/**
 * Milestone 8 accessibility pass. Every control a screen-reader user can reach on the current screen
 * has a role and a spoken name, text fields have a label, and fixed-size controls are 44 points or
 * more. Returns the problems found, for a readable test failure.
 */
export function a11yProblems(): string[] {
  const problems: string[] = [];
  const nodes = screen.container.queryAll((n) => typeof n.type === 'string');
  for (const n of nodes) {
    if (isHiddenFromAccessibility(n)) continue;
    const pressable = !!(n.props.onClick || n.props.onResponderRelease) && isAccessibilityElement(n);
    if (pressable) {
      const role = getRole(n);
      const name = computeAccessibleName(n)?.trim();
      if (!role || role === 'none') problems.push(`no role: ${describeNode(n)}`);
      if (!name) problems.push(`no name: ${describeNode(n)} (${String(role)})`);
      const style = StyleSheet.flatten(n.props.style as never) as { height?: unknown; minHeight?: unknown } | undefined;
      const height = typeof style?.height === 'number' ? style.height : typeof style?.minHeight === 'number' ? style.minHeight : null;
      if (height !== null && height + slop(n) < MIN_TARGET) problems.push(`small target (${height}): ${describeNode(n)}`);
    }
    if (n.type === 'TextInput' && n.props.editable !== false && !computeAccessibleName(n)?.trim() && !n.props.accessibilityLabel) {
      problems.push(`text field without a label: ${describeNode(n)}`);
    }
  }
  return [...new Set(problems)];
}
