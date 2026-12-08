// App entry. Polyfills first: Expo Router may evaluate any route module before app/_layout.tsx, and
// some of those import the mock server, which needs web globals Hermes lacks (see src/lib/polyfills.ts).
import './src/lib/polyfills';
import 'expo-router/entry';
