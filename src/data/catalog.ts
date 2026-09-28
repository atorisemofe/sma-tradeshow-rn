import categoryJson from './category.json';
import featuresJson from './features.json';
import type {
  CatalogData,
  CatalogEntry,
  CategoryKey,
  DeviceKind,
  FeaturesData,
  PartNumberRow,
} from '../types/catalog';

/**
 * Typed, read-only access to the bundled catalog data.
 *
 * Note: the Swift app's JSON files contained trailing commas / JSON5 syntax that strict parsers
 * reject; they were normalised to strict JSON when copied.
 */

const catalog: CatalogData = categoryJson;
const features: FeaturesData = featuresJson;

/** Category order used by the catalog dropdown and the trade-show category grid. */
export const CATEGORY_ORDER: readonly CategoryKey[] = [
  'printers',
  'cashdrawers',
  'scales',
  'stands',
  'scanners',
];

/** Derives the trade-show behaviour of a product from its category and type. */
export function deriveDeviceKind(category: CategoryKey, item: string, type: string): DeviceKind {
  if (item.toLowerCase().includes('mpop')) {
    return 'printer'; // mPOP is a printer + cash drawer combo in every category.
  }
  switch (category) {
    case 'printers':
      return type.toLowerCase() === 'kiosk' ? 'kioskPrinter' : 'printer';
    case 'cashdrawers':
      // The mC-Connect Drawer is a controller the app connects to (up to four drawers), not a drawer.
      return item.toLowerCase().includes('mc-connect') ? 'drawerController' : 'cashDrawer';
    case 'scales':
      return 'scale';
    case 'stands':
      return 'stand';
    case 'scanners':
      return 'scanner';
  }
}

/** Builds the stable id used for navigation params and persistence. */
export function makeProductId(category: CategoryKey, item: string): string {
  return `${category}/${item}`;
}

const entriesByCategory: Record<CategoryKey, CatalogEntry[]> = {
  printers: [],
  cashdrawers: [],
  scales: [],
  stands: [],
  scanners: [],
};
const entriesById = new Map<string, CatalogEntry>();

for (const category of CATEGORY_ORDER) {
  for (const product of catalog[category]) {
    const entry: CatalogEntry = {
      ...product,
      id: makeProductId(category, product.item),
      category,
      kind: deriveDeviceKind(category, product.item, product.type),
    };
    entriesByCategory[category].push(entry);
    entriesById.set(entry.id, entry);
  }
}

/** All products of a category, in JSON order. */
export function getProductsByCategory(category: CategoryKey): readonly CatalogEntry[] {
  return entriesByCategory[category];
}

/** Looks up a product by id, or `undefined` if the id is unknown (e.g. stale persisted data). */
export function getProductById(id: string): CatalogEntry | undefined {
  return entriesById.get(id);
}

/** Key features for a product name; empty when the product has no entry in features.json. */
export function getFeatures(productName: string): readonly string[] {
  return features.model.find(entry => entry.name === productName)?.features ?? [];
}

/**
 * Zips the parallel model arrays into table rows.
 * The arrays are not always the same length in the source data (e.g. SM-T400 has 4 part numbers
 * but 2 names) – the Swift app crashed on that; missing cells are rendered as an em dash here.
 */
export function getPartNumbers(entry: CatalogEntry): PartNumberRow[] {
  const { modelName, modelNumber, modelDescription } = entry.model;
  const rowCount = Math.max(modelName.length, modelNumber.length, modelDescription.length);
  const rows: PartNumberRow[] = [];
  for (let index = 0; index < rowCount; index += 1) {
    rows.push({
      partNumber: modelNumber[index] ?? '—',
      modelName: modelName[index] ?? '—',
      description: modelDescription[index] ?? '—',
    });
  }
  return rows;
}

/** True when a product type is one of the receipt printer types. */
export function isReceiptPrinterType(type: string): boolean {
  return ['thermal', 'impact', 'portable', 'kiosk'].includes(type.toLowerCase());
}

function normalise(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Every product, in category order. */
export function getAllProducts(): readonly CatalogEntry[] {
  return CATEGORY_ORDER.flatMap(category => entriesByCategory[category]);
}

/**
 * Products whose name, tagline, part number or model name contain `query` (case-insensitive).
 * Empty query → [].
 */
export function searchProducts(query: string): CatalogEntry[] {
  const needle = normalise(query);
  if (needle.length === 0) {
    return [];
  }
  return getAllProducts().filter(product =>
    [product.item, product.tagline, ...product.model.modelNumber, ...product.model.modelName].some(
      field => normalise(field).includes(needle),
    ),
  );
}
