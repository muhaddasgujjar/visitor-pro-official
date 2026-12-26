'use client';

import { useTicker } from '~/lib/useTicker';

const WORDS = ['gate.', 'front desk.', 'loading bay.', 'campus.', 'hotel.', 'event.'];
const WORD_MS = 6000;

/** The last words of the headline, one after the other: the old one leaves upwards, the next comes from below. */
export function HeroWords() {
  const current = useTicker(WORD_MS) % WORDS.length;
  return (
    <span className="vp-cyc" style={{ display: 'inline-grid', overflow: 'hidden', verticalAlign: 'bottom', paddingBottom: '.16em', marginBottom: '-.16em', color: 'var(--acc)' }}>
      {WORDS.map((word, i) => {
        const on = i === current;
        const leaving = i === (current + WORDS.length - 1) % WORDS.length;
        return (
          <span
            key={word}
            style={{
              gridArea: '1/1',
              whiteSpace: 'nowrap',
              opacity: on ? 1 : 0,
              transform: `translateY(${on ? '0' : leaving ? '-80%' : '80%'})`,
              transition: 'transform .6s cubic-bezier(.3,.7,.2,1),opacity .45s ease',
            }}
          >
            {word}
          </span>
        );
      })}
    </span>
  );
}
