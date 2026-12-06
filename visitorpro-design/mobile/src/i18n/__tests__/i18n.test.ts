import { isRTL, t } from '..';

describe('i18n helper', () => {
  it('returns English strings', () => {
    expect(t('tabs.home')).toBe('Home');
  });

  it('fills placeholders and leaves unknown ones', () => {
    expect(t('gallery.apiResult', { count: 5, onSite: 3 })).toBe('5 visits · 3 on site');
    expect(t('gallery.apiResult', { count: 5 })).toBe('5 visits · {{onSite}} on site');
  });

  it('knows Urdu is right-to-left', () => {
    expect(isRTL('ur')).toBe(true);
    expect(isRTL('en')).toBe(false);
  });
});
