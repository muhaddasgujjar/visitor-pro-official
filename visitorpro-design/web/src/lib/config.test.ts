import { liveUrl } from './config';

it('turns the API address into the WebSocket address', () => {
  expect(liveUrl('http://localhost:3000/v1')).toBe('ws://localhost:3000/v1/ws');
  expect(liveUrl('https://api.visitorpro.app/v1/')).toBe('wss://api.visitorpro.app/v1/ws');
});
