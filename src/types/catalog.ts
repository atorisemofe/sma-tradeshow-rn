/**
 * Catalog domain types. Shapes mirror the bundled JSON files copied from the Swift app
 * (`src/data/category.json`, `src/data/features.json`).
 */

/** Keys of the five catalog categories, in display order. */
export type CategoryKey = 'printers' | 'cashdrawers' | 'scales' | 'stands' | 'scanners';

/** Parallel arrays describing the orderable SKUs of a product. */
export interface ModelInformation {
  modelName: string[];
  modelNumber: string[];
  modelDescription: string[];
}

/** One product as stored in `category.json`. */
export interface CatalogProduct {
  /** Display name, also used to look up features (e.g. "mC-Print3"). */
  item: string;
  /** Product type label (e.g. "Thermal", "Cash Drawer", "POS Scales"). */
  type: string;
  tagline: string;
  description: string;
  /** Image key; resolved through `src/assets/images/index.ts`. */
  image: string;
  model: ModelInformation;
}

export type CatalogData = Record<CategoryKey, CatalogProduct[]>;

export interface ProductFeatures {
  name: string;
  features: string[];
}

export interface FeaturesData {
  model: ProductFeatures[];
}

/** High-level device kind derived from a product's category/type. Drives trade-show row actions. */
export type DeviceKind =
  | 'printer'
  | 'kioskPrinter'
  | 'cashDrawer'
  /** mC-Connect Drawer: a networked controller for up to four cash drawers (v2.3). */
  | 'drawerController'
  | 'scale'
  | 'stand'
  | 'scanner';

/** A catalog product enriched with its category and a stable id (`<category>/<item>`). */
export interface CatalogEntry extends CatalogProduct {
  id: string;
  category: CategoryKey;
  kind: DeviceKind;
}

/** One row of the Part Numbers table. */
export interface PartNumberRow {
  partNumber: string;
  modelName: string;
  description: string;
}
