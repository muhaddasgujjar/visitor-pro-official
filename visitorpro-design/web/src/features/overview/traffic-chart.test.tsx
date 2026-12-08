import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { TrafficChart } from './traffic-chart';

const bars = [
  { label: '8 AM', count: 3 },
  { label: '10 AM', count: 9 },
  { label: '12 PM', count: 0 },
  { label: '2 PM', count: 1 },
];

it('names every bar, shows a value on hover or focus, and has a table for screen readers', async () => {
  render(<TrafficChart bars={bars} />);
  const peak = screen.getByRole('button', { name: '10 AM: 9 check-ins' });
  expect(screen.getByRole('button', { name: '12 PM: 0 check-ins' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '2 PM: 1 check-in' })).toBeInTheDocument();
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  await userEvent.setup().tab();
  expect(screen.getByRole('tooltip')).toHaveTextContent('3 · 8 AM');
  await userEvent.hover(peak);
  expect(screen.getByRole('tooltip')).toHaveTextContent('9 · 10 AM');
  const table = screen.getByRole('table', { name: 'Check-ins by hour, as a table' });
  expect(table).toHaveTextContent('10 AM9');
});

it('says so when nobody checked in yet', () => {
  render(<TrafficChart bars={[{ label: '8 AM', count: 0 }]} />);
  expect(screen.getByText('No check-ins yet today.')).toBeInTheDocument();
});
