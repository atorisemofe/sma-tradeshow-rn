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
        patterns: [
          {
            group: ['**/native/ScaleNativeModule', '**/native/ScaleMockModule'],
            message:
              'Import the scale bridge only inside src/services/scales. Screens and components use hooks (useScaleDiscovery, useScaleOutput).',
          },
          {
            group: ['**/native/ScannerNativeModule', '**/native/ScannerMockModule'],
            message:
              'Import the scanner bridge only inside src/services/scanners. Screens and components use hooks (useScannerField, useScannerState, useScannerPairing).',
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
      files: [
        'src/services/scales/**/*.ts',
        'src/services/scanners/**/*.ts',
        'src/native/**/*.ts',
        '__tests__/**/*.ts',
      ],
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
