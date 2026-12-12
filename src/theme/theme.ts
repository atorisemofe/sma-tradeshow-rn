/**
 * Design tokens for the whole app.
 *
 * Values are taken from the original iOS storyboards/xibs:
 * - `star-blue` asset colour (#17479E) is the primary brand colour.
 * - iOS system colours (systemRed, systemGreen, systemGray4/6, ...) are reproduced as fixed hex values
 *   so Android renders identically.
 * - Font sizes mirror the storyboard point sizes (iPad, landscape).
 */

export const colors = {
  starBlue: '#17479E',
  starBlueDark: '#0F3474',
  white: '#FFFFFF',
  black: '#000000',
  offWhite: '#FFFFF7',

  textPrimary: '#000000',
  textSecondary: '#555555',
  textTertiary: '#303030',
  textMuted: '#AAAAAA',
  textOnBrand: '#FFFFFF',
  textOnBrandMuted: '#D1D1D6',

  background: '#FFFFFF',
  backgroundGrouped: '#F2F2F7',
  surface: '#FFFFFF',
  separator: '#C6C6C8',
  overlay: 'rgba(128, 128, 128, 0.5)',
  backdrop: 'rgba(0, 0, 0, 0.4)',

  success: '#34C759',
  successDark: '#008C03',
  danger: '#FF3B30',
  warning: '#FFCC00',
  info: '#007AFF',
  disabled: '#8E8E93',
  disabledLight: '#D1D1D6',
  gray6: '#F2F2F7',
  shadow: '#555555',

  /** POS Shop placeholder tiles (items without a photo), one per section. */
  posStar: '#17479E',
  posDrinks: '#6F4E37',
  posSnacks: '#C46A1A',
  posRetail: '#2E7D6B',
} as const;

export type ColorToken = keyof typeof colors;

export const fontFamily = {
  /** Montserrat Medium – headline on the Home screen. */
  heading: 'Montserrat-Medium',
  /** Open Sans Regular – body copy on the Home screen. */
  body: 'OpenSans-Regular',
  /** Open Sans SemiBold – button captions on the Home screen. */
  bodySemiBold: 'OpenSans-SemiBold',
} as const;

export const fontSize = {
  xs: 12,
  sm: 15,
  base: 16,
  md: 17,
  lg: 18,
  xl: 20,
  xxl: 22,
  title3: 25,
  title2: 28,
  title1: 30,
  largeTitle: 35,
  display: 40,
  /** Live weight on the Scale Output screen. */
  weight: 96,
  /** Amount due / change due on the POS checkout. */
  posAmount: 64,
} as const;

export const fontWeight = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 28,
  xxl: 35,
  xxxl: 60,
} as const;

export const radius = {
  sm: 5,
  md: 10,
  lg: 15,
  pill: 999,
} as const;

export const sizes = {
  homeButton: 260,
  homeButtonIcon: 160,
  tradeShowRowImage: 145,
  addProductImage: 128,
  categoryTileImage: 235,
  actionButtonHeight: 35,
  actionButtonWidth: 150,
  addButtonWidth: 215,
  addButtonHeight: 45,
  productInfoImageHeight: 400,
  headerIcon: 24,
  dragHandle: 28,
  bluetoothIcon: 20,
  buttonIcon: 18,
  splashLogo: { width: 467, height: 185 },
  splashTagline: { width: 385, height: 50 },
  homeBackgroundLogo: { width: 491, height: 471 },
  homeHeaderTop: 110,
  /** Gap between the three Home tiles (fits 1080-pt-wide iPads in landscape). */
  homeTileGap: 80,
  sheetWidth: 360,
  menuWidth: 320,
  dropdownMinWidth: 220,
  contentMaxWidth: 900,
  deviceStatusButtonWidth: 350,
  partNumberColumn: 160,
  modelColumn: 220,
  /** StarSCAN pairing codes (Data Matrix / Code 128) on the Pair Scanner screen. */
  pairingDataMatrix: 260,
  bleModeCode: 260,
  stationLineImage: 64,
  slotPickerWidth: 620,
  swipeActionWidth: 128,
  pairingCode128: { width: 640, height: 170 },
  scannerFieldWidth: 420,
  /** POS Shop (v2.5). */
  posCartWidth: 420,
  posTileImage: 120,
  posStatusDot: 10,
  posQuantityButton: 36,
  posPayButtonHeight: 64,
  posBarcodeHeight: 64,
  posBarcodeModule: 2,
  posPayWidth: 560,
  posTenderButtonWidth: 150,
} as const;

export const lineHeight = {
  body: 28,
} as const;

/** iOS-style drop shadow used on cards and the Home buttons (`setRadiusWithShadow`). */
export const shadows = {
  card: {
    shadowColor: colors.shadow,
    shadowOffset: { width: 1.5, height: 1.5 },
    shadowOpacity: 0.7,
    shadowRadius: 1,
    elevation: 4,
  },
} as const;

export const animation = {
  splashDelayMs: 500,
  splashDurationMs: 1000,
  fadeInMs: 200,
  homeButtonDelayMs: 200,
} as const;

export const theme = {
  colors,
  fontFamily,
  fontSize,
  fontWeight,
  lineHeight,
  spacing,
  radius,
  sizes,
  shadows,
  animation,
} as const;

export type Theme = typeof theme;
