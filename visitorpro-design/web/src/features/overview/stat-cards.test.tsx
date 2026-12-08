import { render, screen } from '@testing-library/react';

import type { Visit, VisitSummary } from '@/api/schema';

import { StatCards } from './stat-cards';

const summary: VisitSummary = {
  onSite: 3, expected: 2, leftToday: 5, overstay: 0, capacity: null, pendingRequests: 0,
  staffOnDuty: 2, activePasses: 2, openAlerts: 0, avgVisitMinutes: 42.4, recent: [],
};
const visit = (name: string, minutesFromNow: number) =>
  ({ id: name, status: 'expected', expectedAt: new Date(Date.now() + minutesFromNow * 60_000).toISOString(), visitor: { name } }) as unknown as Visit;

it('names the next arrival, or says how many are past their time', () => {
  const { rerender } = render(<StatCards summary={summary} expected={[visit('Later', 90), visit('Soon', 30), visit('Late', -20)]} live={false} />);
  expect(screen.getByText(/^Next: Soon, /)).toBeInTheDocument();
  expect(screen.getByText('Average visit 42 min')).toBeInTheDocument();
  expect(screen.getByText('All clear')).toBeInTheDocument();
  rerender(<StatCards summary={summary} expected={[visit('Late', -20), visit('Later late', -5)]} live={false} />);
  expect(screen.getByText('2 past their expected time')).toBeInTheDocument();
  rerender(<StatCards summary={{ ...summary, expected: 0 }} expected={[]} live />);
  expect(screen.getByText('Nobody else expected')).toBeInTheDocument();
  expect(screen.getByText('Live')).toBeInTheDocument();
});
