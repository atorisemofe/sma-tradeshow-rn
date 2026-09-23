module.exports = {
  presets: ['module:@react-native/babel-preset'],
  // Required by react-native-reanimated v4 (must be listed last).
  plugins: ['react-native-worklets/plugin'],
};
