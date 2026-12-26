import { DownloadBar } from '~/components/DownloadBar';
import { Footer } from '~/components/Footer';
import { Header } from '~/components/Header';
import { PointerEffects } from '~/components/PointerEffects';
import { AppGuide } from '~/components/sections/AppGuide';
import { GetStarted } from '~/components/sections/GetStarted';
import { Hero } from '~/components/sections/Hero';
import { HowItWorks } from '~/components/sections/HowItWorks';
import { Organizations } from '~/components/sections/Organizations';
import { PhoneShowcase } from '~/components/sections/PhoneShowcase';
import { Record } from '~/components/sections/Record';
import { Roles } from '~/components/sections/Roles';
import { Security } from '~/components/sections/Security';
import { WebConsole } from '~/components/sections/WebConsole';
import { Why } from '~/components/sections/Why';
import { ThemeScript } from '~/components/ThemeScript';

export default function Home() {
  return (
    // ThemeScript may add the dark class before React starts, hence suppressHydrationWarning.
    <div id="vp-root" className="vp-root" style={{ width: '100%', background: 'var(--bg)', color: 'var(--ink)', overflowX: 'clip' }} suppressHydrationWarning>
      <ThemeScript />
      <Header />
      <div className="vp-lift">
        <main>
          <Hero />
          <PhoneShowcase />
          {/* The download bar sticks inside this block, so it only shows after the hero. */}
          <div className="vp-afterhero" style={{ position: 'relative' }}>
            <Record />
            <Why />
            <HowItWorks />
            <AppGuide />
            <WebConsole />
            <Organizations />
            <Roles />
            <Security />
            <GetStarted />
            <DownloadBar />
          </div>
        </main>
      </div>
      <Footer />
      <PointerEffects />
    </div>
  );
}
