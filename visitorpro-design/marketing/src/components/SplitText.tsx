import type { ReactNode } from 'react';

import { css } from '~/lib/css';

/** sw: words that rise in; wv: words in a wave; pw: paragraph words on scroll; hw: paragraph words on load. */
type Kind = 'sw' | 'wv' | 'pw' | 'hw';

/**
 * Splits text into animated words, and into letters if asked. Text between asterisks is highlighted,
 * and \n breaks the line. The position variables (--w for the word, --p from 0 to 1) drive the
 * animations in globals.css. Split letters are drawn by CSS (data-t) and hidden from screen readers, so the text is in the page once.
 */
export function SplitText({ text, kind, letters = false, markClass = 'vp-mark' }: { text: string; kind: Kind; letters?: boolean; markClass?: string }) {
  const plain = text.replaceAll('*', '').replaceAll('\n', ' ');
  const steps = (letters ? plain.replaceAll(' ', '').length : text.split(/[\s*]+/).filter(Boolean).length) - 1;
  let word = 0;
  let step = 0;
  const progress = () => (steps > 0 ? step++ / steps : 0).toFixed(3);

  const split = (part: string) =>
    part.split(/(\s)/).map((piece, i): ReactNode => {
      if (piece === '') return null;
      if (piece === '\n') return <br key={i} />;
      if (piece === ' ') return ' ';
      if (!letters) {
        return (
          <span key={i} className={`vp-${kind}`} style={css({ '--w': word++, '--p': progress() })}>
            {piece}
          </span>
        );
      }
      return (
        <span key={i} className={`vp-${kind}`} style={css({ '--w': word++ })}>
          {[...piece].map((letter, j) => (
            <span key={j} className="vp-lt" data-t={letter} style={css({ '--p': progress() })} />
          ))}
        </span>
      );
    });

  const parts = text.split('*').map((part, i) =>
    i % 2 ? (
      <span key={i} className={markClass}>
        {split(part)}
      </span>
    ) : (
      split(part)
    ),
  );
  if (!letters) return <>{parts}</>;
  return (
    <>
      <span className="vp-sr">{plain}</span>
      <span aria-hidden="true">{parts}</span>
    </>
  );
}
