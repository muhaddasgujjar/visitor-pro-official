import { safeNext } from './redirect';

it('goes back only to a page on this site', () => {
  expect(safeNext('/visitors?status=on_site')).toBe('/visitors?status=on_site');
  for (const bad of [null, '', 'https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)']) {
    expect(safeNext(bad)).toBe('/');
  }
});
