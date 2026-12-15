import type { ImageSourcePropType } from 'react-native';

/**
 * Static image registry. React Native requires literal `require()` calls, so every bundled image is listed here.
 * Product images were downscaled from the Swift asset catalog (some originals were 10–15 MB).
 */

const productImages: Readonly<Record<string, ImageSourcePropType>> = {
  'cashdrawer-cd3-1': require('./products/cashdrawer-cd3-1.jpg'),
  'cashdrawer-cd4-1': require('./products/cashdrawer-cd4-1.jpg'),
  'cashdrawer-cd5-1': require('./products/cashdrawer-cd5-1.jpg'),
  'cashdrawer-mc-connect-1': require('./products/cashdrawer-mc-connect-1.jpg'),
  'mc-label-1': require('./products/mc-label-1.jpg'),
  'mc-label2-1': require('./products/mc-label2-1.jpg'),
  'mc-print2-1-blk': require('./products/mc-print2-1-blk.jpg'),
  'mc-print3-1-blk': require('./products/mc-print3-1-blk.jpg'),
  'mpop-1-blk': require('./products/mpop-1-blk.jpg'),
  'munite-display-desktop-1': require('./products/munite-display-desktop-1.jpg'),
  'munite-display-kiosk-1': require('./products/munite-display-kiosk-1.jpg'),
  'munite-display-mount-1': require('./products/munite-display-mount-1.jpg'),
  'scale-mg-s1501-1': require('./products/scale-mg-s1501-1.jpg'),
  'scale-mg-s322-1': require('./products/scale-mg-s322-1.jpg'),
  'scale-mg-s8200-1': require('./products/scale-mg-s8200-1.jpg'),
  'scale-mg-t30-1': require('./products/scale-mg-t30-1.jpg'),
  'scanner-bsd-40u-1': require('./products/scanner-bsd-40u-1.jpg'),
  'scanner-bsd-fr4080-1': require('./products/scanner-bsd-fr4080-1.jpg'),
  'scanner-bsh-20b-bl-1': require('./products/scanner-bsh-20b-bl-1.jpg'),
  'scanner-bsh-20u-bl-1': require('./products/scanner-bsh-20u-bl-1.jpg'),
  'scanner-bsh-32b-bl-1': require('./products/scanner-bsh-32b-bl-1.jpg'),
  'scanner-bsh-32u-bl-1': require('./products/scanner-bsh-32u-bl-1.jpg'),
  'scanner-bsh-hr2081-1': require('./products/scanner-bsh-hr2081-1.jpg'),
  'scanner-bsh-hr2081bt-1': require('./products/scanner-bsh-hr2081bt-1.jpg'),
  'sk1-211-1': require('./products/sk1-211-1.jpg'),
  'sk1-221-1': require('./products/sk1-221-1.jpg'),
  'sk1-311-1': require('./products/sk1-311-1.jpg'),
  'sk1-311sk-1': require('./products/sk1-311sk-1.jpg'),
  'sk1-321-1': require('./products/sk1-321-1.jpg'),
  'sk1-41-1': require('./products/sk1-41-1.jpg'),
  'sk5-31-1': require('./products/sk5-31-1.jpg'),
  'sm-l200-1': require('./products/sm-l200-1.jpg'),
  'sm-s230i-1': require('./products/sm-s230i-1.jpg'),
  'sm-t300-1': require('./products/sm-t300-1.jpg'),
  'sm-t400i-1': require('./products/sm-t400i-1.jpg'),
  'sp700-1-blk': require('./products/sp700-1-blk.jpg'),
  'tsp1000-1-blk': require('./products/tsp1000-1-blk.jpg'),
  'tsp143iii-1-blk': require('./products/tsp143iii-1-blk.jpg'),
  'tsp143iv-1-blk': require('./products/tsp143iv-1-blk.jpg'),
  'tsp143ivsk-1-blk': require('./products/tsp143ivsk-1-blk.jpg'),
  'tsp654iisk-1-blk': require('./products/tsp654iisk-1-blk.jpg'),
  'tsp743ii-1-blk': require('./products/tsp743ii-1-blk.jpg'),
  'tsp847ii-1-blk': require('./products/tsp847ii-1-blk.jpg'),
  'tsp847iirx-1-blk': require('./products/tsp847iirx-1-blk.jpg'),
};

const fallbackProductImage: ImageSourcePropType = require('./products/image-not-available.jpg');

/**
 * Resolves a catalog image key (case-insensitive, as in the iOS asset catalog) to a bundled image.
 * Falls back to the "image not available" placeholder.
 */
export function getProductImage(key: string): ImageSourcePropType {
  return productImages[key.toLowerCase()] ?? fallbackProductImage;
}

/** POS Shop product illustrations (v2.5.1), keyed by product id. Drawn in `scripts/pos-art/art.py`. */
const posProductImages: Readonly<Record<string, ImageSourcePropType>> = {
  'drink-chai': require('./pos/drink-chai.png'),
  'drink-cold-brew': require('./pos/drink-cold-brew.png'),
  'drink-espresso': require('./pos/drink-espresso.png'),
  'drink-iced-tea': require('./pos/drink-iced-tea.png'),
  'drink-latte': require('./pos/drink-latte.png'),
  'drink-mocha': require('./pos/drink-mocha.png'),
  'drink-orange-juice': require('./pos/drink-orange-juice.png'),
  'drink-water': require('./pos/drink-water.png'),
  'retail-cap': require('./pos/retail-cap.png'),
  'retail-mug': require('./pos/retail-mug.png'),
  'retail-notebook': require('./pos/retail-notebook.png'),
  'retail-pen': require('./pos/retail-pen.png'),
  'retail-sunglasses': require('./pos/retail-sunglasses.png'),
  'retail-tote': require('./pos/retail-tote.png'),
  'retail-tshirt': require('./pos/retail-tshirt.png'),
  'retail-water-bottle': require('./pos/retail-water-bottle.png'),
  'snack-bagel': require('./pos/snack-bagel.png'),
  'snack-bar': require('./pos/snack-bar.png'),
  'snack-chips': require('./pos/snack-chips.png'),
  'snack-chocolate': require('./pos/snack-chocolate.png'),
  'snack-cookie': require('./pos/snack-cookie.png'),
  'snack-croissant': require('./pos/snack-croissant.png'),
  'snack-muffin': require('./pos/snack-muffin.png'),
  'snack-sandwich': require('./pos/snack-sandwich.png'),
};

/** The POS Shop illustration for a product id, or `undefined` if it has none. */
export function getPosProductImage(key: string): ImageSourcePropType | undefined {
  return posProductImages[key];
}

export const brandImages = {
  logoWhite: require('./brand/star-logo-white.png') as ImageSourcePropType,
  logoBlue: require('./brand/star-logo-blue.png') as ImageSourcePropType,
  alwaysLeadingWhite: require('./brand/star-alai-white.png') as ImageSourcePropType,
  logoBackground: require('./brand/star-logo-bg.png') as ImageSourcePropType,
} as const;

/**
 * StarSCAN setup codes. `bleMode` is Star's "first time barcode reader setup" code from the StarSCAN iOS
 * SDK README (github.com/star-micronics/starlabs-starscan-sdk-ios): it switches a BSH-20B / BSH-32B
 * from Bluetooth keyboard (HID) mode to the BLE mode the SDK needs. Bundled so it works offline.
 */
export const scannerImages = {
  bleMode: require('./scanner/starscan-ble-mode.png') as ImageSourcePropType,
} as const;

export const iconImages = {
  catalog: require('./icons/catalog-icon.png') as ImageSourcePropType,
  tradeShow: require('./icons/trade-show-icon.png') as ImageSourcePropType,
  posShop: require('./icons/pos-shop-icon.png') as ImageSourcePropType,
  bluetooth: require('./icons/bluetooth.png') as ImageSourcePropType,
  printers: require('./icons/printer-linear-icon.png') as ImageSourcePropType,
  cashdrawers: require('./icons/cashdrawer-linear-icon.png') as ImageSourcePropType,
  scales: require('./icons/scale-linear-icon.png') as ImageSourcePropType,
  stands: require('./icons/stands-linear-icon.png') as ImageSourcePropType,
  scanners: require('./icons/scanner-linear-icon.png') as ImageSourcePropType,
} as const;
