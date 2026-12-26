import type { Faq } from '~/lib/seo';

/** Questions that open on their own, without JavaScript. The answers are always in the page. */
export function FaqList({ faqs }: { faqs: Faq[] }) {
  return (
    <div className="vp-faq">
      {faqs.map((f, i) => (
        <details key={f.q} open={i === 0}>
          <summary>
            <h3>{f.q}</h3>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M5 12h14M12 5v14" />
            </svg>
          </summary>
          <p>{f.a}</p>
        </details>
      ))}
    </div>
  );
}
