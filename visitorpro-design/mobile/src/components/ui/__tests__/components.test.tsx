import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text as RNText } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TABS_BY_ROLE } from '@/features/navigation/tabs';

import { Avatar, BottomTabs, Button, Chip, Input, Sheet, TOAST_DURATION_MS, ToastProvider, Toggle, initialsOf, tintFor, useToast } from '..';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const withInsets = (ui: React.ReactElement) => <SafeAreaProvider initialMetrics={metrics}>{ui}</SafeAreaProvider>;

describe('Button', () => {
  it('presses and exposes its label', async () => {
    const onPress = jest.fn();
    await render(<Button label="Check in" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Check in' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not press when disabled or loading', async () => {
    const onPress = jest.fn();
    await render(
      <>
        <Button label="Disabled" disabled onPress={onPress} />
        <Button label="Saving" loading onPress={onPress} />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Disabled' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Saving' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Disabled' }));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('meets the 44pt touch target', async () => {
    await render(<Button label="Small" size="medium" />);
    const style = screen.getByRole('button', { name: 'Small' }).props.style as Record<string, unknown>[];
    const minHeight = [style].flat(3).reduce<number>((h, s) => (s && typeof s === 'object' && 'minHeight' in s ? Number(s.minHeight) : h), 0);
    expect(minHeight).toBeGreaterThanOrEqual(44);
  });
});

describe('Toggle', () => {
  it('is a switch that reports its state and flips', async () => {
    const onValueChange = jest.fn();
    await render(<Toggle label="Require ID scan" description="Capture CNIC" value={false} onValueChange={onValueChange} />);
    const toggle = screen.getByRole('switch', { name: 'Require ID scan' });
    expect(toggle).not.toBeChecked();
    await fireEvent.press(toggle);
    expect(onValueChange).toHaveBeenCalledWith(true);
  });

  it('shows checked when on', async () => {
    await render(<Toggle label="Photo" value onValueChange={() => undefined} />);
    expect(screen.getByRole('switch', { name: 'Photo' })).toBeChecked();
  });
});

describe('Chip', () => {
  it('shows a count and its selected state', async () => {
    const onPress = jest.fn();
    await render(<Chip label="On site" count={3} selected onPress={onPress} />);
    const chip = screen.getByRole('button', { name: 'On site · 3' });
    expect(chip).toBeSelected();
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
  });
});

describe('Input', () => {
  it('shows a label and an error message', async () => {
    const onChangeText = jest.fn();
    await render(<Input label="CNIC" placeholder="12345-1234567-1" error="Enter the CNIC as 12345-1234567-1" onChangeText={onChangeText} />);
    await fireEvent.changeText(screen.getByLabelText('CNIC'), '12345');
    expect(onChangeText).toHaveBeenCalledWith('12345');
    expect(screen.getByText('Enter the CNIC as 12345-1234567-1')).toBeOnTheScreen();
  });
});

describe('Avatar', () => {
  it('shows initials with a stable tint', async () => {
    expect(initialsOf('Rina Sari')).toBe('RS');
    expect(initialsOf('  hamza  ')).toBe('H');
    expect(initialsOf('')).toBe('--');
    expect(tintFor('Rina Sari')).toBe(tintFor('Rina Sari'));
    await render(<Avatar name="Rina Sari" />);
    expect(screen.getByText('RS')).toBeOnTheScreen();
    expect(screen.getByLabelText('Rina Sari')).toBeOnTheScreen();
  });
});

describe('Sheet', () => {
  it('renders its title and content only when visible', async () => {
    const view = await render(
      withInsets(
        <Sheet visible={false} onClose={() => undefined} title="Check out Rina Sari?">
          <RNText>Body</RNText>
        </Sheet>,
      ),
    );
    expect(screen.queryByText('Check out Rina Sari?')).toBeNull();
    await view.rerender(
      withInsets(
        <Sheet visible onClose={() => undefined} title="Check out Rina Sari?">
          <RNText>Body</RNText>
        </Sheet>,
      ),
    );
    expect(screen.getByText('Check out Rina Sari?')).toBeOnTheScreen();
    expect(screen.getByText('Body')).toBeOnTheScreen();
  });
});

function ToastTrigger() {
  const toast = useToast();
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="ok" onPress={() => toast.show('Rina checked in')} />
      <Pressable accessibilityRole="button" accessibilityLabel="warn" onPress={() => toast.show('Keep at least one admin', 'warning')} />
    </>
  );
}

describe('Toast', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows a success toast, then a warning toast, and hides after 2.8 seconds', async () => {
    await render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'ok' }));
    expect(screen.getByTestId('toast-success')).toBeOnTheScreen();
    expect(screen.getByText('Rina checked in')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'warn' }));
    expect(screen.getByTestId('toast-warning')).toBeOnTheScreen();
    expect(screen.queryByTestId('toast-success')).toBeNull();

    await act(async () => {
      jest.advanceTimersByTime(TOAST_DURATION_MS + 500);
    });
    expect(screen.queryByTestId('toast-warning')).toBeNull();
  });
});

describe('BottomTabs', () => {
  it.each([
    ['staff', ['Home', 'Visitors', 'Passes', 'Alerts'], 'Register visitor'],
    ['admin', ['Home', 'Visitors', 'Team', 'Reports'], 'Register visitor'],
    ['guard', ['Gate', 'On site', 'Alerts', 'Profile'], 'Scan pass'],
  ] as const)('renders the %s tabs and centre action from data', async (role, tabs, center) => {
    const onTabPress = jest.fn();
    const onCenterPress = jest.fn();
    await render(withInsets(<BottomTabs config={TABS_BY_ROLE[role]} activeKey="home" onTabPress={onTabPress} onCenterPress={onCenterPress} />));
    expect(screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel)).toEqual(tabs);
    expect(screen.getAllByRole('tab')[0]).toBeSelected();
    await fireEvent.press(screen.getByRole('tab', { name: tabs[1] }));
    expect(onTabPress).toHaveBeenCalledWith('visitors');
    await fireEvent.press(screen.getByRole('button', { name: center }));
    expect(onCenterPress).toHaveBeenCalledWith(TABS_BY_ROLE[role].center.key);
  });
});
