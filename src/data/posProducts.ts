import type { PosCategory, PosProduct } from '../types/pos';
import { demoBarcode } from '../utils/pos';

/**
 * POS Shop products, in three sections: coffee & drinks, food & snacks and retail merchandise.
 * Each has an illustration (`image` = its id in the POS image registry). Prices are demo prices.
 * Barcodes are in-store EAN-13 codes (prefix 200), so the barcode sheet can be scanned at the booth.
 */

/** Display order of the shop's category tabs. */
export const POS_CATEGORIES: readonly PosCategory[] = ['drinks', 'snacks', 'retail'];

type ProductSeed = Omit<PosProduct, 'barcode' | 'image'>;

// prettier-ignore
const SEEDS: readonly ProductSeed[] = [
  // Coffee & drinks
  { id: 'drink-latte', name: 'Latte', category: 'drinks', priceCents: 550 },
  { id: 'drink-espresso', name: 'Espresso', category: 'drinks', priceCents: 325 },
  { id: 'drink-cold-brew', name: 'Cold Brew', category: 'drinks', priceCents: 475 },
  { id: 'drink-mocha', name: 'Mocha', category: 'drinks', priceCents: 575 },
  { id: 'drink-chai', name: 'Chai Latte', category: 'drinks', priceCents: 525 },
  { id: 'drink-iced-tea', name: 'Iced Tea', category: 'drinks', priceCents: 375 },
  { id: 'drink-water', name: 'Bottled Water', category: 'drinks', priceCents: 199 },
  { id: 'drink-orange-juice', name: 'Orange Juice', category: 'drinks', priceCents: 349 },
  // Food & snacks
  { id: 'snack-muffin', name: 'Blueberry Muffin', category: 'snacks', priceCents: 350 },
  { id: 'snack-croissant', name: 'Croissant', category: 'snacks', priceCents: 395 },
  { id: 'snack-bagel', name: 'Sesame Bagel', category: 'snacks', priceCents: 300 },
  { id: 'snack-sandwich', name: 'Breakfast Sandwich', category: 'snacks', priceCents: 695 },
  { id: 'snack-bar', name: 'Granola Bar', category: 'snacks', priceCents: 249 },
  { id: 'snack-chips', name: 'Potato Chips', category: 'snacks', priceCents: 179 },
  { id: 'snack-chocolate', name: 'Chocolate Bar', category: 'snacks', priceCents: 225 },
  { id: 'snack-cookie', name: 'Chocolate Chip Cookie', category: 'snacks', priceCents: 275 },
  // Retail shop
  { id: 'retail-tote', name: 'Tote Bag', category: 'retail', priceCents: 1500 },
  { id: 'retail-tshirt', name: 'T-Shirt', category: 'retail', priceCents: 2200 },
  { id: 'retail-cap', name: 'Baseball Cap', category: 'retail', priceCents: 1800 },
  { id: 'retail-mug', name: 'Coffee Mug', category: 'retail', priceCents: 1200 },
  { id: 'retail-water-bottle', name: 'Water Bottle', category: 'retail', priceCents: 1800 },
  { id: 'retail-notebook', name: 'Notebook', category: 'retail', priceCents: 699 },
  { id: 'retail-pen', name: 'Pen', category: 'retail', priceCents: 249 },
  { id: 'retail-sunglasses', name: 'Sunglasses', category: 'retail', priceCents: 2499 },
];

/** All shop products, each with its illustration and demo EAN-13 (the n-th product gets number n). */
export const POS_PRODUCTS: readonly PosProduct[] = SEEDS.map((seed, index) => ({
  ...seed,
  image: seed.id,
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
