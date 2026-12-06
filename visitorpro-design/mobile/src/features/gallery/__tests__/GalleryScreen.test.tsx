import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components/ui';

import { GalleryScreen } from '../GalleryScreen';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

async function renderGallery() {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <GalleryScreen />
        </ToastProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
}

describe('GalleryScreen', () => {
  it('shows every component section', async () => {
    await renderGallery();
    for (const title of ['Colors', 'Type scale', 'Buttons', 'Cards', 'Inputs', 'Chips', 'Toggles', 'Avatars', 'Sheet', 'Toasts', 'Bottom tabs', 'Role permissions', 'Playbooks', 'Mock API']) {
      expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    }
  });

  it('switches the playbook by organization type', async () => {
    await renderGallery();
    expect(screen.getByText('Interview candidate')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Hospital' }));
    expect(screen.getByText('ICU or isolation visit')).toBeOnTheScreen();
    expect(screen.queryByText('Interview candidate')).toBeNull();
  });

  it('formats and masks a CNIC as it is typed', async () => {
    await renderGallery();
    await fireEvent.changeText(screen.getByLabelText('CNIC'), '3520212344821');
    expect(screen.getByDisplayValue('35202-1234482-1')).toBeOnTheScreen();
    expect(screen.getByText(/·····-·······-4821/)).toBeOnTheScreen();
  });
});
