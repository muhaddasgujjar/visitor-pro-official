import Link from 'next/link';

import { FaqList } from '~/components/FaqList';
import { SplitText } from '~/components/SplitText';
import { homeFaqs } from '~/content/faq';
import { topics } from '~/content/guides';

/** Plain answers to what people ask first, and the way to the longer pages. */
export function Answers() {
  return (
    <section id="faq" className="vp-answers">
      <div>
        <div className="vp-eb" style={{ fontSize: '14px', fontWeight: 800, color: 'var(--acc)', letterSpacing: '.08em', textTransform: 'uppercase' }}>Questions and answers</div>
        <h2 className="vp-split" style={{ margin: '12px 0 0', textWrap: 'balance' }}>
          <SplitText kind="sw" text="What people ask *before they start*." />
        </h2>
        <nav aria-label="Read more" className="vp-more">
          {topics.map((g) => (
            <Link key={g.path} href={g.path} prefetch={false}>
              {g.name}
            </Link>
          ))}
        </nav>
      </div>
      <FaqList faqs={homeFaqs} />
    </section>
  );
}
