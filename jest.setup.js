/* eslint-env jest */
// In-memory AsyncStorage (v3 ships its own mock) for store tests.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest'),
);
