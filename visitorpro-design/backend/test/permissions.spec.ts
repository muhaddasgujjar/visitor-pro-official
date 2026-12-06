/** One permission map: the server's, the mobile app's and x-permissions in docs/openapi.yaml must agree. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { AUDITED_ACTIONS, PERMISSIONS, actions, roles } from '../src/common/permissions';
import { openapiDocument } from '../src/health/health.controller';

type Spec = {
  'x-permissions': { roles: string[]; map: Record<string, Record<string, string>>; audited: string[] };
  paths: Record<string, Record<string, { 'x-permission'?: string }>>;
};
const spec = openapiDocument() as Spec;

it('matches x-permissions in the contract', () => {
  expect(spec['x-permissions'].roles).toEqual([...roles]);
  expect(spec['x-permissions'].map).toEqual(PERMISSIONS);
  expect(spec['x-permissions'].audited).toEqual([...AUDITED_ACTIONS]);
});

it('is the same file as the mobile app’s map (apart from the header comment)', () => {
  const body = (path: string) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n').replace(/^\/\*\*[\s\S]*?\*\/\s*/, '');
  const mobile = join(__dirname, '../../mobile/src/lib/permissions.ts');
  expect(body(join(__dirname, '../src/common/permissions.ts'))).toBe(body(mobile));
});

it('names only known actions on routes', () => {
  const used = Object.values(spec.paths).flatMap((ops) => Object.values(ops).flatMap((op) => (op['x-permission'] ? [op['x-permission']] : [])));
  for (const action of used) expect(actions).toContain(action);
});

it('no route code compares role names (except the admin count of the last-admin rule)', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []));
  const offending = files(join(__dirname, '../src'))
    .filter((f) => !f.endsWith('permissions.ts'))
    .flatMap((f) => readFileSync(f, 'utf8').split('\n').filter((l) => /role\s*[!=]==\s*'(staff|guard)'|'(staff|guard)'\s*[!=]==\s*\w*role/.test(l)).map((l) => `${f}: ${l.trim()}`));
  expect(offending).toEqual([]);
});
