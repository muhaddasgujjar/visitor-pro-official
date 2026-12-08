/** Stands in for Next.js's cookie store in tests (next/headers is mocked in setup.ts). */
export type CookieOptions = { httpOnly?: boolean; secure?: boolean; sameSite?: string; path?: string; maxAge?: number };

export const jar = new Map<string, { value: string; options: CookieOptions }>();

export const cookieStore = {
  get: (name: string) => {
    const c = jar.get(name);
    return c ? { name, value: c.value } : undefined;
  },
  set: (name: string, value: string, options: CookieOptions = {}) => {
    if (options.maxAge === 0 || value === '') jar.delete(name);
    else jar.set(name, { value, options });
  },
};
