import { ShieldIcon } from '~/components/ShieldIcon';
import { SiteMenu } from '~/components/SiteMenu';
import { ThemeToggle } from '~/components/ThemeToggle';
import { site } from '~/lib/site';

const sections = [
  { href: '#how', label: 'How it works' },
  { href: '#app', label: 'Mobile app' },
  { href: '#console', label: 'Web console' },
  { href: '#orgs', label: 'Organizations' },
  { href: '#security', label: 'Security' },
];

export function Header() {
  return (
    <header className="vp-nav vp-drop" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <a href="#top" aria-label="Visitor Pro home" style={{ display: 'flex', alignItems: 'center' }}>
        <span style={{ background: '#2456E8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <ShieldIcon />
        </span>
        Visitor Pro
      </a>
      <nav className="vp-navlinks" aria-label="Sections" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px' }}>
        {sections.map((s) => (
          <a key={s.href} className="vp-link" href={s.href}>{s.label}</a>
        ))}
      </nav>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <ThemeToggle />
        <a className="vp-link vp-signin" href={site.consoleUrl}>Console sign in</a>
        <a className="vp-btn vp-dark vp-nav-cta" href="#start" style={{ minHeight: '44px', fontSize: '15px' }}>Get started</a>
        <SiteMenu sections={sections} consoleUrl={site.consoleUrl} />
      </div>
    </header>
  );
}
