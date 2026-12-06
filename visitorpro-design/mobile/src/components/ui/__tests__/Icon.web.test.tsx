import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { BrandMark } from '@/features/auth/AuthHeader';

import { Icon, iconNames } from '../Icon';

/**
 * The web build passes every Svg prop to the DOM <svg>. React Native-only props there (accessible,
 * importantForAccessibility) made React DOM log errors on every icon. Any console error fails here.
 */
describe('icons on the web renderer', () => {
  let errors: string[];
  let spy: jest.SpyInstance;
  beforeEach(() => {
    errors = [];
    spy = jest.spyOn(console, 'error').mockImplementation((...args: unknown[]) => void errors.push(args.map(String).join(' ')));
  });
  afterEach(() => spy.mockRestore());

  async function renderDom(element: React.ReactElement) {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => root.render(element));
    return { host, unmount: () => act(() => root.unmount()) };
  }

  it('renders every icon as a clean, hidden <svg>', async () => {
    const { host, unmount } = await renderDom(
      <>
        {iconNames.map((name) => (
          <Icon key={name} name={name} color="primary" />
        ))}
      </>,
    );
    const svgs = host.querySelectorAll('svg');
    expect(svgs).toHaveLength(iconNames.length);
    for (const svg of svgs) {
      expect(svg.hasAttribute('accessible')).toBe(false);
      expect(svg.hasAttribute('importantforaccessibility')).toBe(false);
      // Hidden from screen readers by the wrapping view.
      expect(svg.closest('[aria-hidden="true"]')).not.toBeNull();
    }
    expect(errors).toEqual([]);
    await unmount();
  });

  it('renders the brand mark of the splash and auth screens without console errors', async () => {
    const { host, unmount } = await renderDom(<BrandMark />);
    expect(host.textContent).toContain('VisitorPro');
    expect(host.querySelector('svg')).not.toBeNull();
    expect(errors).toEqual([]);
    await unmount();
  });
});
