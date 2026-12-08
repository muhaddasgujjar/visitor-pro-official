import { internationalDigits, shareUrl } from '../shareLink';

describe('messages sent from this phone', () => {
  it('turns any phone format into international digits', () => {
    expect(internationalDigits('+92 300 1234567')).toBe('923001234567');
    expect(internationalDigits('0300 1234567')).toBe('923001234567');
    expect(internationalDigits('0092-300-1234567')).toBe('923001234567');
    expect(internationalDigits('+44 20 7946 0958')).toBe('442079460958');
  });

  it('opens WhatsApp through wa.me with the text filled in', () => {
    expect(shareUrl({ channel: 'whatsapp', phone: '+923001234567', text: 'Pass VP-1 & code 123456' }, 'ios')).toBe(
      'https://wa.me/923001234567?text=Pass%20VP-1%20%26%20code%20123456',
    );
  });

  it('opens the SMS app with the body, in each platform form', () => {
    const share = { channel: 'sms' as const, phone: '03001234567', text: 'Hi there' };
    expect(shareUrl(share, 'ios')).toBe('sms:+923001234567&body=Hi%20there');
    expect(shareUrl(share, 'android')).toBe('sms:+923001234567?body=Hi%20there');
  });
});
