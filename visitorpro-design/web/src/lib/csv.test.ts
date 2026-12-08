import { csvLine, parseCsv } from './csv';

it('reads quoted cells, doubled quotes, CRLF, a BOM and blank lines', () => {
  const text = '\uFEFFname,company\r\n"Ali, Raza","The ""Best"" Co"\r\n\r\nSana,\n';
  expect(parseCsv(text)).toEqual([
    ['name', 'company'],
    ['Ali, Raza', 'The "Best" Co'],
    ['Sana', ''],
  ]);
});

it('keeps line breaks inside quotes and reads a last line with no line end', () => {
  expect(parseCsv('a,b\n"one\ntwo",x')).toEqual([
    ['a', 'b'],
    ['one\ntwo', 'x'],
  ]);
});

it('refuses a quote that is never closed', () => {
  expect(() => parseCsv('a\n"open')).toThrow(/never closed/);
});

it('writes cells a spreadsheet will not run as formulas', () => {
  expect(csvLine(['=SUM(A1)', 'say "hi"', '+92 300'])).toBe(`"'=SUM(A1)","say ""hi""","'+92 300"`);
});
