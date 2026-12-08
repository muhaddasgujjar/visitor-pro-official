import { vi } from 'vitest';

/** What next/navigation does in the page under test (mocked in each component test). */
export const nav = { replace: vi.fn(), push: vi.fn(), path: '/', search: new URLSearchParams() };

export const navigationMock = () => ({
  useRouter: () => ({ replace: nav.replace, push: nav.push, back: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => nav.path,
  useSearchParams: () => nav.search,
});
