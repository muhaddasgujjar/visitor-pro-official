import { formatCnicInput, isValidCnic, maskIdNumber } from '../validation';

describe('CNIC validation', () => {
  it.each(['12345-1234567-1', '35202-1234482-1', ' 61101-2345678-5 '])('accepts %s', (v) => {
    expect(isValidCnic(v)).toBe(true);
  });

  it.each(['1234512345671', '12345-123456-1', '12345-1234567-12', 'ABCDE-1234567-1', '12345 1234567 1', ''])('rejects %s', (v) => {
    expect(isValidCnic(v)).toBe(false);
  });

  it('formats digits while typing', () => {
    expect(formatCnicInput('123')).toBe('123');
    expect(formatCnicInput('123451')).toBe('12345-1');
    expect(formatCnicInput('123451234567')).toBe('12345-1234567');
    expect(formatCnicInput('1234512345671')).toBe('12345-1234567-1');
    expect(formatCnicInput('12345-12345671999')).toBe('12345-1234567-1');
  });
});

describe('ID masking (PRD section 9)', () => {
  it('masks a CNIC to the last four digits', () => {
    expect(maskIdNumber('35202-1234482-1')).toBe('·····-·······-4821');
  });

  it('never leaks more than four characters', () => {
    const masked = maskIdNumber('12345-1234567-1');
    expect(masked.replace(/[·-]/g, '')).toHaveLength(4);
  });

  it('masks passports and short values', () => {
    expect(maskIdNumber('AB1234567')).toBe('·····4567');
    expect(maskIdNumber('123')).toBe('···');
  });
});
