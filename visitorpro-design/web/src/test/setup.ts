import '@testing-library/jest-dom/vitest';

import { afterEach, vi } from 'vitest';

import { cookieStore, jar } from './cookie-jar';

vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));

afterEach(() => jar.clear());
