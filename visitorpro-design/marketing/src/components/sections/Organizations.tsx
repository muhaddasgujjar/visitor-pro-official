import Link from 'next/link';

import { OrgPlaybooks } from '~/components/OrgPlaybooks';
import { SplitText } from '~/components/SplitText';
import { industries } from '~/content/industries';

export function Organizations() {
  return (
    <section id="orgs" style={{ maxWidth: '1240px', margin: '0 auto', padding: '96px 32px 24px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: '20px 40px' }}>
        <div style={{ maxWidth: '760px' }}>
          <div className="vp-eb" style={{ fontSize: '14px', fontWeight: 800, color: 'var(--acc)', letterSpacing: '.08em', textTransform: 'uppercase' }}>Built around your kind of gate</div>
          <h2 className="vp-split" style={{ margin: '12px 0 0', fontSize: 'clamp(32px,4.4vw,44px)', lineHeight: 1.1, letterSpacing: '-.03em', fontWeight: 800, textWrap: 'balance' }}>
            <SplitText kind="wv" letters text="Pick your organization. *The app adapts.*" />
          </h2>
          <p style={{ margin: '16px 0 0', fontSize: '18px', lineHeight: 1.6, color: 'var(--body)' }}>
            <SplitText kind="pw" text="Each type ships with its own visit scenarios, house rules and gate checklists. Admins can edit them from the web console." />
          </p>
        </div>
        <span className="vp-tx" style={{ fontSize: '13px', fontWeight: 700, color: 'var(--muted)' }}>Tap a card to open its playbook</span>
      </div>
      <OrgPlaybooks />
      <nav aria-label="Pages by organization" className="vp-more vp-more-row">
        <span>Read how it works for</span>
        {industries.map((g) => (
          <Link key={g.path} href={g.path} prefetch={false}>
            {g.name}
          </Link>
        ))}
      </nav>
    </section>
  );
}
