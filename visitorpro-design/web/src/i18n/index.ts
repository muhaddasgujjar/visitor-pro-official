import { en, type TranslationKey } from './en';

export type { TranslationKey };

/** Translate a key; {{name}} placeholders come from params. A missing key shows itself, never crashes. */
export function t(key: TranslationKey, params?: Record<string, string | number>): string {
  const text: string = en[key] ?? key;
  return params ? text.replace(/\{\{(\w+)\}\}/g, (m, k: string) => (k in params ? String(params[k]) : m)) : text;
}
