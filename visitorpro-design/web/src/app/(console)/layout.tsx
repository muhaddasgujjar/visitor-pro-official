import type { ReactNode } from 'react';

import { ConsoleGate } from '~/components/console-gate';

export default function ConsoleLayout({ children }: { children: ReactNode }) {
  return <ConsoleGate>{children}</ConsoleGate>;
}
