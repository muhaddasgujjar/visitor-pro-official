const shared = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // MSW v3 and its dependencies are ESM only, so Babel must transform them.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|react-native-svg|react-native-qrcode-svg|msw|@mswjs/.*|outvariant|until-async|is-node-process|strict-event-emitter|headers-polyfill|@open-draft/.*|tough-cookie|cookie|graphql|path-to-regexp|statuses|type-fest|@bundled-es-modules/.*)',
  ],
};

/** @type {import('jest').Config} */
module.exports = {
  // Router tests render the whole app; the first one also transforms every route.
  testTimeout: 30000,
  projects: [
    {
      ...shared,
      displayName: 'native',
      preset: 'jest-expo',
      testPathIgnorePatterns: ['/node_modules/', '/.expo/', '\.web\.test\.tsx?$'],
    },
    {
      // Renders with react-native-web and React DOM, where an invalid DOM prop is a console error.
      ...shared,
      displayName: 'web',
      preset: 'jest-expo/web',
      testMatch: ['<rootDir>/src/**/*.web.test.ts?(x)'],
      moduleNameMapper: {
        ...shared.moduleNameMapper,
        '^@react-native/assets-registry/registry$': '<rootDir>/test/assetRegistry.ts',
      },
    },
  ],
};
