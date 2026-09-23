module.exports = {
  root: true,
  extends: '@react-native',
  rules: {
    // Project code-quality rules (see docs/ADR-001-architecture.md).
    '@typescript-eslint/no-explicit-any': 'error',
    'react-native/no-inline-styles': 'error',
    'react-native/no-color-literals': 'error',
    // React Navigation header render props are the documented pattern.
    'react/no-unstable-nested-components': ['warn', { allowAsProps: true }],
    'no-restricted-imports': [
      'error',
      {
        paths: [
          {
            name: 'react-native-star-io10',
            message:
              'Import the printer SDK only inside src/services/printer. Screens and components use hooks (usePrinter, usePrinterDiscovery, ...).',
          },
        ],
      },
    ],
  },
  overrides: [
    {
      files: ['src/services/printer/**/*.ts'],
      rules: { 'no-restricted-imports': 'off' },
    },
    {
      // Binary encoders (PNG, bitmap font) need bitwise operators.
      files: ['src/services/printer/receipts/raster/**/*.ts', '__tests__/raster.test.ts'],
      rules: { 'no-bitwise': 'off' },
    },
    {
      files: ['src/theme/**/*.ts'],
      rules: { 'react-native/no-color-literals': 'off' },
    },
  ],
};
