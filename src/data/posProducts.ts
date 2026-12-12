import type { PosCategory, PosProduct } from '../types/pos';
import { demoBarcode } from '../utils/pos';

/**
 * POS Shop products (v2.5), in four sections: Star products (with the catalog's photos), coffee &
 * drinks, food & snacks, and retail merchandise. Items without a photo yet (`image: null`) show a
 * lettered tile. Prices are demo prices. Barcodes are in-store EAN-13 codes (prefix 200), so
 * the barcode sheet can be scanned at the booth.
 */

/** Display order of the shop's category tabs. */
export const POS_CATEGORIES: readonly PosCategory[] = ['star', 'drinks', 'snacks', 'retail'];

type ProductSeed = Omit<PosProduct, 'barcode'>;

// prettier-ignore
const SEEDS: readonly ProductSeed[] = [
  // Star products (catalog photos)
  { id: 'star-mc-print3', name: 'mC-Print3', category: 'star', priceCents: 34900, image: 'mc-print3-1-blk' },
  { id: 'star-mc-print2', name: 'mC-Print2', category: 'star', priceCents: 29900, image: 'mc-print2-1-blk' },
  { id: 'star-mpop', name: 'mPOP', category: 'star', priceCents: 39900, image: 'mpop-1-blk' },
  { id: 'star-tsp143iv', name: 'TSP143IV', category: 'star', priceCents: 32900, image: 'tsp143iv-1-blk' },
  { id: 'star-tsp143iv-sk', name: 'TSP143IV SK', category: 'star', priceCents: 37900, image: 'tsp143ivsk-1-blk' },
  { id: 'star-mc-label3', name: 'mC-Label3', category: 'star', priceCents: 44900, image: 'mc-label-1' },
  { id: 'star-sm-l200', name: 'SM-L200', category: 'star', priceCents: 27900, image: 'sm-l200-1' },
  { id: 'star-cd3', name: 'CD3 Cash Drawer', category: 'star', priceCents: 12900, image: 'cashdrawer-cd3-1' },
  { id: 'star-cd5', name: 'CD5 Cash Drawer', category: 'star', priceCents: 18900, image: 'cashdrawer-cd5-1' },
  { id: 'star-mc-connect', name: 'mC-Connect Drawer', category: 'star', priceCents: 17500, image: 'cashdrawer-mc-connect-1' },
  { id: 'star-bsh-32b', name: 'BSH-32B Scanner', category: 'star', priceCents: 19900, image: 'scanner-bsh-32b-bl-1' },
  { id: 'star-bsh-20b', name: 'BSH-20B Scanner', category: 'star', priceCents: 19300, image: 'scanner-bsh-20b-bl-1' },
  { id: 'star-bsd-40u', name: 'BSD-40U Scanner', category: 'star', priceCents: 15900, image: 'scanner-bsd-40u-1' },
  { id: 'star-mg-t', name: 'mG-T Scale', category: 'star', priceCents: 24900, image: 'scale-mg-t30-1' },
  { id: 'star-munite-stand', name: 'mUnite Stand', category: 'star', priceCents: 8900, image: 'munite-display-desktop-1' },
  // Coffee & drinks
  { id: 'drink-latte', name: 'Latte', category: 'drinks', priceCents: 550, image: null },
  { id: 'drink-cold-brew', name: 'Cold Brew', category: 'drinks', priceCents: 475, image: null },
  { id: 'drink-mocha', name: 'Mocha', category: 'drinks', priceCents: 575, image: null },
  { id: 'drink-chai', name: 'Chai Latte', category: 'drinks', priceCents: 525, image: null },
  { id: 'drink-water', name: 'Bottled Water', category: 'drinks', priceCents: 199, image: null },
  { id: 'drink-orange-juice', name: 'Orange Juice', category: 'drinks', priceCents: 349, image: null },
  // Food & snacks
  { id: 'snack-muffin', name: 'Blueberry Muffin', category: 'snacks', priceCents: 350, image: null },
  { id: 'snack-croissant', name: 'Croissant', category: 'snacks', priceCents: 395, image: null },
  { id: 'snack-bar', name: 'Granola Bar', category: 'snacks', priceCents: 249, image: null },
  { id: 'snack-chips', name: 'Potato Chips', category: 'snacks', priceCents: 179, image: null },
  { id: 'snack-chocolate', name: 'Chocolate Bar', category: 'snacks', priceCents: 225, image: null },
  { id: 'snack-cookie', name: 'Chocolate Chip Cookie', category: 'snacks', priceCents: 275, image: null },
  // Retail shop
  { id: 'retail-tote', name: 'Tote Bag', category: 'retail', priceCents: 1500, image: null },
  { id: 'retail-tshirt', name: 'T-Shirt', category: 'retail', priceCents: 2200, image: null },
  { id: 'retail-water-bottle', name: 'Water Bottle', category: 'retail', priceCents: 1800, image: null },
  { id: 'retail-notebook', name: 'Notebook', category: 'retail', priceCents: 699, image: null },
  { id: 'retail-pen', name: 'Pen', category: 'retail', priceCents: 249, image: null },
  { id: 'retail-sunglasses', name: 'Sunglasses', category: 'retail', priceCents: 2499, image: null },
];

/** All shop products, each with its demo EAN-13 (the n-th product gets number n). */
export const POS_PRODUCTS: readonly PosProduct[] = SEEDS.map((seed, index) => ({
  ...seed,
  barcode: demoBarcode(index + 1),
}));

/** Products in one category, in display order. */
export function posProductsIn(category: PosCategory): PosProduct[] {
  return POS_PRODUCTS.filter(product => product.category === category);
}

/** Case-insensitive search by name or barcode digits. */
export function searchPosProducts(query: string): PosProduct[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return [...POS_PRODUCTS];
  }
  return POS_PRODUCTS.filter(
    product => product.name.toLowerCase().includes(needle) || product.barcode.includes(needle),
  );
}
