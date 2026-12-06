import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors, type ColorName } from '@/theme';

/** Stroke icons copied from the design canvas (24x24, stroke 2, round caps). */
const icons = {
  home: [<Path key="a" d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />],
  users: [
    <Circle key="a" cx="9" cy="8" r="3.5" />,
    <Path key="b" d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />,
    <Path key="c" d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.2.7 3.5 2.6 3.5 5.7" />,
  ],
  plus: [<Path key="a" d="M12 5v14M5 12h14" />],
  ticket: [
    <Path key="a" d="M3 9a2 2 0 0 0 0 6v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a2 2 0 0 1 0-6V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1z" />,
    <Path key="b" d="M14 5v14" strokeDasharray="2 3" />,
  ],
  bell: [<Path key="a" d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />, <Path key="b" d="M10 21h4" />],
  shield: [<Path key="a" d="M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6z" />, <Path key="b" d="m9 12 2 2 4-4" />],
  chart: [<Path key="a" d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3" />],
  scan: [
    <Path key="a" d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />,
    <Path key="b" d="M4 12h16" />,
  ],
  user: [<Circle key="a" cx="12" cy="8" r="4" />, <Path key="b" d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />],
  check: [<Path key="a" d="m5 12.5 4.5 4.5L19 7.5" />],
  warning: [<Path key="a" d="M12 4 2.5 20h19z" />, <Path key="b" d="M12 10v4M12 17v.01" />],
  search: [<Circle key="a" cx="11" cy="11" r="7" />, <Path key="b" d="m20 20-3.5-3.5" />],
  chevronRight: [<Path key="a" d="m9 6 6 6-6 6" />],
  chevronDown: [<Path key="a" d="m6 9 6 6 6-6" />],
  close: [<Path key="a" d="M6 6l12 12M18 6 6 18" />],
  back: [<Path key="a" d="M19 12H5M11 6l-6 6 6 6" />],
  logout: [<Path key="a" d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M16 8l4 4-4 4M20 12H9" />],
  idCard: [
    <Path key="a" d="M3 6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />,
    <Circle key="b" cx="9" cy="11" r="2" />,
    <Path key="c" d="M6 16c.6-1.4 1.7-2 3-2s2.4.6 3 2M14 10h4M14 14h3" />,
  ],
  building: [<Path key="a" d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 10h4a1 1 0 0 1 1 1v10M3 21h18M8 8h3M8 12h3M8 16h3" />],
  wifiOff: [<Path key="a" d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.7M19 13a10 10 0 0 0-2.4-1.7M2 9.5a15 15 0 0 1 4.5-2.8M22 9.5A15 15 0 0 0 11 5.1M12 20h.01" />],
  mail: [<Path key="a" d="M3 6h18v12H3z" />, <Path key="b" d="m3 7 9 6 9-6" />],
  phone: [<Path key="a" d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />],
  key: [<Circle key="a" cx="8" cy="15" r="4" />, <Path key="b" d="m11 12 9-9M17 6l3 3M14 9l2 2" />],
  globe: [<Circle key="a" cx="12" cy="12" r="9" />, <Path key="b" d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />],
  clock: [<Circle key="a" cx="12" cy="12" r="9" />, <Path key="b" d="M12 7v5l3 2" />],
  refresh: [<Path key="a" d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" />],
  briefcase: [<Path key="a" d="M3 8h18v12H3zM8 8V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3M3 13h18" />],
  pin: [<Path key="a" d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />, <Circle key="b" cx="12" cy="10" r="2.5" />],
  eye: [<Path key="a" d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />, <Circle key="b" cx="12" cy="12" r="3" />],
  eyeOff: [<Path key="a" d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2" />],
  lock: [<Path key="a" d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />],
  share: [<Path key="a" d="M12 3v12M7 8l5-5 5 5" />, <Path key="b" d="M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6" />],
  siren: [<Path key="a" d="M6 18v-6a6 6 0 0 1 12 0v6" />, <Path key="b" d="M4 18h16v3H4zM12 2v2M4.2 5.2l1.4 1.4M19.8 5.2l-1.4 1.4" />],
  truck: [<Path key="a" d="M5 16v-4l2-5h10l2 5v4M3 16h18v3H3zM7.5 12h9" />],
  list: [<Path key="a" d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />],
  minus: [<Path key="a" d="M5 12h14" />],
  copy: [<Path key="a" d="M6 3h8l4 4v14H6z" />, <Path key="b" d="M14 3v4h4M9 12h6M9 16h6" />],
  download: [<Path key="a" d="M12 4v11M7 11l5 5 5-5M5 20h14" />],
} as const;

export type IconName = keyof typeof icons;

export const iconNames = Object.keys(icons) as IconName[];

type IconProps = {
  name: IconName;
  size?: number;
  color?: ColorName | (string & {});
  strokeWidth?: number;
};

export function Icon({ name, size = 24, color = 'ink', strokeWidth = 2 }: IconProps) {
  const stroke = color in colors ? colors[color as ColorName] : color;
  // Icons are decoration: the button or row around them carries the label. aria-hidden goes on a View,
  // which React Native maps to the native hidden flags and react-native-web to the aria-hidden attribute.
  // Svg gets SVG attributes only: on web it passes every prop to the DOM <svg>, so React Native props
  // such as accessible or importantForAccessibility there are invalid DOM attributes.
  return (
    <View aria-hidden style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        {icons[name]}
      </Svg>
    </View>
  );
}
