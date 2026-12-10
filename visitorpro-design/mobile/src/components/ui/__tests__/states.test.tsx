import { useNetInfo } from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiError } from '@/api/errors';
import { LoginScreen } from '@/features/auth/LoginScreen';

import { EmptyState, ErrorState, LoadingState, QueryView } from '../states';
import { ToastProvider } from '../Toast';

jest.mock('expo-router', () => ({ router: { canGoBack: () => false, replace: jest.fn(), back: jest.fn() }, useCanGoBack: () => false }));

const netInfo = useNetInfo as jest.Mock;
const setOffline = (offline: boolean) =>
  netInfo.mockReturnValue({ isConnected: !offline, isInternetReachable: !offline, type: offline ? 'none' : 'wifi', details: null });

const query = <T,>(over: Partial<{ data: T; error: unknown; isPending: boolean }>) => ({
  data: undefined as T | undefined,
  error: null,
  isPending: false,
  refetch: jest.fn(),
  ...over,
});

afterEach(() => setOffline(false));

describe('screen states', () => {
  it('renders loading, empty, error and data from a query', async () => {
    const empty = <EmptyState title="empty" />;
    const view = (q: ReturnType<typeof query<string[]>>) => (
      <QueryView query={q as never} isEmpty={(d: string[]) => d.length === 0} empty={empty}>
        {(d: string[]) => <LoadingState label={`rows ${d.length}`} />}
      </QueryView>
    );
    const r = await render(view(query<string[]>({ isPending: true })));
    expect(screen.getByTestId('state-loading')).toBeOnTheScreen();
    await r.rerender(view(query<string[]>({ data: [] })));
    expect(screen.getByTestId('state-empty')).toBeOnTheScreen();
    const failed = query<string[]>({ error: new ApiError('forbidden', 'x', 403) });
    await r.rerender(view(failed));
    expect(screen.getByTestId('state-error')).toHaveTextContent(/Your role does not allow this action/);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(failed.refetch).toHaveBeenCalled();
    await r.rerender(view(query<string[]>({ data: ['a', 'b'] })));
    expect(screen.getByText('rows 2')).toBeOnTheScreen();
    // A failed refresh (offline) keeps what is already on the phone.
    await r.rerender(view(query<string[]>({ data: ['a', 'b'], error: new ApiError('network', 'x', 0) })));
    expect(screen.getByText('rows 2')).toBeOnTheScreen();
    expect(screen.queryByTestId('state-error')).toBeNull();
  });

  it('says the device is offline instead of a generic error', async () => {
    setOffline(true);
    await render(<ErrorState error={new ApiError('network', 'x', 0)} />);
    expect(screen.getByText('You are offline')).toBeOnTheScreen();
  });

  it('shows the offline strip on a form and blocks submitting', async () => {
    setOffline(true);
    await render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <QueryClientProvider client={new QueryClient()}>
          <ToastProvider>
            <LoginScreen />
          </ToastProvider>
        </QueryClientProvider>
      </SafeAreaProvider>,
    );
    expect(screen.getByTestId('state-offline')).toHaveTextContent('You are offline. Connect to the internet to continue.');
    expect(screen.getByTestId('login-submit')).toBeDisabled();
  });
});
