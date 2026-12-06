import { en, type TranslationKey } from './en';

export type { TranslationKey };

export type Locale = 'en';

type Dictionary = Record<TranslationKey, string>;

const dictionaries: Record<Locale, Dictionary> = { en };

/** Locales that render right-to-left. Urdu ('ur') joins this list in Phase 1.5. */
const rtlLocales: readonly string[] = ['ur'];

let currentLocale: Locale = 'en';

export function setLocale(locale: Locale): void {
  currentLocale = locale;
}

export function getLocale(): Locale {
  return currentLocale;
}

export function isRTL(locale: string = currentLocale): boolean {
  return rtlLocales.includes(locale);
}

/**
 * Translate a key. Placeholders use {{name}} and are replaced from params.
 * Falls back to English, then to the key itself, so a missing string never crashes a screen.
 */
export function t(key: TranslationKey, params?: Record<string, string | number>): string {
  const template = dictionaries[currentLocale][key] ?? en[key] ?? key;
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
