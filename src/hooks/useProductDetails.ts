import { useMemo } from 'react';
import { getFeatures, getPartNumbers, getProductById, isReceiptPrinterType } from '../data/catalog';
import { strings } from '../i18n/strings';
import type { CatalogEntry, PartNumberRow } from '../types/catalog';

export interface ProductDetails {
  product: CatalogEntry;
  /** "Thermal Receipt Printer" for printers, otherwise the raw type. */
  typeLabel: string;
  features: readonly string[];
  partNumbers: PartNumberRow[];
}

/**
 * Loads everything the Product Info / Part Numbers screens display.
 * @returns `undefined` when the id does not match a bundled product.
 */
export function useProductDetails(productId: string): ProductDetails | undefined {
  return useMemo(() => {
    const product = getProductById(productId);
    if (!product) {
      return undefined;
    }
    return {
      product,
      typeLabel: isReceiptPrinterType(product.type)
        ? `${product.type} ${strings.productInfo.receiptPrinterSuffix}`
        : product.type,
      features: getFeatures(product.item),
      partNumbers: getPartNumbers(product),
    };
  }, [productId]);
}
