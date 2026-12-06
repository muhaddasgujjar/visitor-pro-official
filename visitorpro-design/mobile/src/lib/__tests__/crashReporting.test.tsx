import * as Sentry from '@sentry/react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { CrashScreen } from '@/features/navigation/CrashScreen';

import { scrubBreadcrumb, scrubEvent, scrubText, scrubUrl } from '../crashReporting';

describe('crash reports never carry personal data (rule 3)', () => {
  it('removes ID numbers, phone numbers, emails and tokens from text', () => {
    expect(scrubText('Visitor 35202-1234567-1 failed')).toBe('Visitor [redacted] failed');
    expect(scrubText('CNIC 3520212345671')).toBe('CNIC [redacted]');
    expect(scrubText('Call +92 300 1234567 now')).toBe('Call [redacted] now');
    expect(scrubText('Sent to hamza.ali@example.com')).toBe('Sent to [redacted]');
    expect(scrubText('Authorization: Bearer abc.def-ghi')).toBe('Authorization: [redacted]');
    expect(scrubText('open visitorpro://reset-password?token=reset_t12_x9&x=1')).toBe('open visitorpro://reset-password?token=[redacted]&x=1');
    expect(scrubText('Pass VP-0472 not found')).toBe('Pass VP-0472 not found');
  });

  it('drops query strings from URLs', () => {
    expect(scrubUrl('https://api.example.com/visits?q=Sana%20Malik#x')).toBe('https://api.example.com/visits');
  });

  it('keeps only the user id, the scrubbed message and stack, and no request body or extras', () => {
    const event = scrubEvent({
      type: undefined,
      message: 'Failed for 35202-1234567-1',
      user: { id: 'u_imran', username: 'imran.shah', email: 'imranshah@example.com', ip_address: '1.2.3.4' },
      request: { url: 'https://api.example.com/visits?q=Sana', method: 'GET', headers: { Authorization: 'Bearer x' }, data: '{"idNumber":"35202-1234567-1"}' },
      extra: { visitor: 'Sana Malik' },
      exception: { values: [{ type: 'Error', value: 'Bad phone +92 300 1110003' }] },
      breadcrumbs: [
        { category: 'console', message: 'Sana Malik' },
        { category: 'fetch', data: { url: 'https://api.example.com/watchlist?q=Kashif', method: 'GET' } },
        { category: 'navigation', data: { from: '/visit/v_sana', to: '/reset-password?token=abc' } },
      ],
    });
    expect(event.user).toEqual({ id: 'u_imran' });
    expect(event.message).toBe('Failed for [redacted]');
    expect(event.request).toEqual({ url: 'https://api.example.com/visits', method: 'GET' });
    expect(event.extra).toBeUndefined();
    expect(event.exception?.values?.[0]?.value).toBe('Bad phone [redacted]');
    expect(event.breadcrumbs).toEqual([
      { category: 'fetch', message: undefined, data: { url: 'https://api.example.com/watchlist', method: 'GET' } },
      { category: 'navigation', message: undefined, data: { from: '/visit/v_sana', to: '/reset-password' } },
    ]);
    expect(scrubBreadcrumb({ category: 'console', message: 'x' })).toBeNull();
  });
});

describe('crash reporting set-up', () => {
  const ORIGINAL = process.env.EXPO_PUBLIC_SENTRY_DSN;
  afterEach(() => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = ORIGINAL;
    jest.clearAllMocks();
  });

  it('stays off without a DSN', () => {
    delete process.env.EXPO_PUBLIC_SENTRY_DSN;
    jest.isolateModules(() => {
      const m = jest.requireActual<typeof import('../crashReporting')>('../crashReporting');
      m.initCrashReporting();
      m.reportError(new Error('x'));
      expect(m.crashReportingEnabled).toBe(false);
    });
    expect(Sentry.init).not.toHaveBeenCalled();
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  it('starts once with a DSN, without screenshots, view trees or default personal data', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://key@o1.ingest.sentry.io/1';
    jest.isolateModules(() => {
      const m = jest.requireActual<typeof import('../crashReporting')>('../crashReporting');
      m.initCrashReporting();
      m.initCrashReporting();
      m.setCrashContext('u_imran', 'org_crescent', 'guard');
      m.reportError(new Error('boom'));
    });
    expect(Sentry.init).toHaveBeenCalledTimes(1);
    expect(Sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({ sendDefaultPii: false, attachScreenshot: false, attachViewHierarchy: false, reportAccessibilityIdentifier: false, enableCaptureFailedRequests: false }),
    );
    expect(Sentry.setUser).toHaveBeenCalledWith({ id: 'u_imran' });
    expect(Sentry.setTag).toHaveBeenCalledWith('role', 'guard');
    expect(Sentry.captureException).toHaveBeenCalledWith(new Error('boom'));
  });
});

describe('root error boundary', () => {
  it('shows a plain message and lets the user try again', async () => {
    const retry = jest.fn(async () => undefined);
    await render(<CrashScreen error={new Error('Cannot read property x of 35202-1234567-1')} retry={retry} />);
    expect(screen.getByText('Something went wrong')).toBeOnTheScreen();
    expect(screen.queryByText(/Cannot read property/)).toBeNull();
    await fireEvent.press(screen.getByTestId('crash-retry'));
    expect(retry).toHaveBeenCalled();
  });
});
