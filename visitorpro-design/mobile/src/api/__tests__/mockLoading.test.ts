/** Milestone 8: a build against the real API never loads the mock server (MSW and seed data). */
describe('mock server loading', () => {
  const ORIGINAL = process.env.EXPO_PUBLIC_API_URL;
  afterEach(() => {
    process.env.EXPO_PUBLIC_API_URL = ORIGINAL;
    jest.dontMock('@/mocks/runtime');
  });

  it('is not loaded when EXPO_PUBLIC_API_URL is set', () => {
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.com';
    const loaded = jest.fn();
    jest.isolateModules(() => {
      jest.doMock('@/mocks/runtime', () => {
        loaded();
        return {};
      });
      const api = jest.requireActual<typeof import('@/api')>('@/api');
      expect(api.usingMockApi).toBe(false);
      // The screens that offer mock-only help check the flag first.
      jest.requireActual('@/features/auth/LoginScreen');
      jest.requireActual('@/features/auth/ForgotPasswordScreen');
      jest.requireActual('@/features/orgs/JoinScreen');
    });
    expect(loaded).not.toHaveBeenCalled();
  });

  it('is loaded on first use when no API is set', () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    jest.isolateModules(() => {
      const api = jest.requireActual<typeof import('@/api')>('@/api');
      expect(api.usingMockApi).toBe(true);
    });
  });
});
