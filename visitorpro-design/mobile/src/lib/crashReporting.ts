import * as Sentry from '@sentry/react-native';

/**
 * Crash reporting (Milestone 8, PRD section 10: Sentry). Off unless EXPO_PUBLIC_SENTRY_DSN is set.
 * Rule 3, never log personal data: no screenshots or view trees, no request bodies or headers, no
 * user name or email, and every text that leaves the phone goes through `scrubText` first.
 */
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
export const crashReportingEnabled = !!dsn;

const REDACTED = '[redacted]';
const PATTERNS: RegExp[] = [
  // CNIC 12345-1234567-1, with or without dashes, and other long digit runs (passport, phone, card).
  /\b\d{5}-?\d{7}-?\d\b/g,
  /\+?\d[\d\s-]{7,}\d/g,
  // Email addresses.
  /[^\s@<>()"']+@[^\s@<>()"']+\.[^\s@<>()"']+/g,
  // Tokens: bearer headers, reset links, QR tokens, refresh tokens in query strings.
  /\bBearer\s+[\w.-]+/gi,
  /([?&](?:token|code|refreshToken|key)=)[^&\s#]+/gi,
];

/** Removes ID numbers, phone numbers, emails and tokens from a text. */
export function scrubText(text: string): string {
  return PATTERNS.reduce((out, re) => out.replace(re, (match, prefix?: string) => (typeof prefix === 'string' && match.startsWith(prefix) ? `${prefix}${REDACTED}` : REDACTED)), text);
}

/** A URL without its query string or fragment (they can carry tokens and search terms like names). */
export function scrubUrl(url: string): string {
  return url.split(/[?#]/)[0] ?? '';
}

type ScrubbableEvent = Sentry.ErrorEvent;

/** Applied to every event before it is sent. Exported for tests. */
export function scrubEvent(event: ScrubbableEvent): ScrubbableEvent {
  const out: ScrubbableEvent = { ...event };
  if (out.message) out.message = scrubText(out.message);
  if (out.exception?.values) {
    out.exception = { ...out.exception, values: out.exception.values.map((v) => ({ ...v, value: v.value ? scrubText(v.value) : v.value })) };
  }
  // Only the opaque user id is kept: it lets support find a crash without naming the person.
  out.user = out.user?.id ? { id: out.user.id } : undefined;
  if (out.request) out.request = { url: out.request.url ? scrubUrl(out.request.url) : undefined, method: out.request.method };
  delete out.extra;
  if (out.breadcrumbs) out.breadcrumbs = out.breadcrumbs.map(scrubBreadcrumb).filter((b): b is Sentry.Breadcrumb => b !== null);
  return out;
}

export function scrubBreadcrumb(crumb: Sentry.Breadcrumb): Sentry.Breadcrumb | null {
  // Console output may hold anything; it is not sent.
  if (crumb.category === 'console') return null;
  const data = crumb.data ? { ...crumb.data } : undefined;
  if (data && typeof data.url === 'string') data.url = scrubUrl(data.url);
  if (data && typeof data.to === 'string') data.to = scrubUrl(data.to);
  if (data && typeof data.from === 'string') data.from = scrubUrl(data.from);
  return { ...crumb, message: crumb.message ? scrubText(crumb.message) : crumb.message, data };
}

let started = false;

/** Called once at app start. */
export function initCrashReporting(): void {
  if (!dsn || started) return;
  started = true;
  Sentry.init({
    dsn,
    environment: process.env.EXPO_PUBLIC_APP_ENV ?? 'development',
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    reportAccessibilityIdentifier: false,
    enableCaptureFailedRequests: false,
    tracesSampleRate: 0.1,
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (crumb) => scrubBreadcrumb(crumb),
  });
}

/** Who and where, as ids only: set on sign-in and organization switch, cleared on sign-out. */
export function setCrashContext(userId: string | null, orgId: string | null, role: string | null): void {
  if (!started) return;
  Sentry.setUser(userId ? { id: userId } : null);
  Sentry.setTag('org_id', orgId ?? 'none');
  Sentry.setTag('role', role ?? 'none');
}

/** Reports an error caught by a boundary or a handler. */
export function reportError(error: unknown): void {
  if (!started) return;
  Sentry.captureException(error);
}
