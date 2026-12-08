import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';

import { Providers } from '~/components/providers';
import type { Session } from '~/lib/session';

/** Live updates stay off in component tests: the console polls, as it does when the socket is down. */
class NoSocket {
  onopen = null;
  onmessage = null;
  onclose = null;
  send() {}
  close() {}
}

export function renderWith(session: Session, ui: ReactNode) {
  vi.stubGlobal('WebSocket', NoSocket);
  return render(<Providers session={session}>{ui}</Providers>);
}
