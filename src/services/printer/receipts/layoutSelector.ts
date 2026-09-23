import type { PrinterModelId, ReceiptLayout, ReceiptType } from '../../../types/printer';
import { isTwoInchModel, usesDetectedPaperWidth } from '../../../utils/printerModels';
import { normalizePaperWidthMm } from '../../../utils/paperWidth';

/** Maps a media width (mm) to the closest layout that fits. mC-Label3 accepts 1" to 3" media. */
export function layoutForPaperWidth(widthMm: number): ReceiptLayout {
  if (widthMm >= 72) {
    return 'threeInch';
  }
  if (widthMm >= 50) {
    return 'twoInch';
  }
  if (widthMm >= 30) {
    return 'label39mm';
  }
  return 'label25mm';
}

/**
 * Chooses the receipt layout for a printer.
 *
 * Mirrors `TradeShowMainViewController.testPrint` in the Swift app, extended for the full
 * mC-Label3 media range (1" to 3"):
 * - mC-Label3 picks the layout from the detected paper width (any receipt type);
 * - otherwise the "39mm" receipt uses the 39 mm layout;
 * - 2-inch printers use the 2-inch layout, everything else the 3-inch layout.
 */
export function selectReceiptLayout(
  model: PrinterModelId,
  receipt: ReceiptType | 'connectionTest',
  detectedPaperWidth: number | undefined,
): ReceiptLayout {
  const widthMm = usesDetectedPaperWidth(model)
    ? normalizePaperWidthMm(detectedPaperWidth)
    : undefined;

  if (receipt === 'label39mm') {
    // The label template is at most 39 mm wide; narrower media gets the 1-inch version.
    return widthMm !== undefined && widthMm < 30 ? 'label25mm' : 'label39mm';
  }
  if (widthMm !== undefined) {
    return layoutForPaperWidth(widthMm);
  }
  if (usesDetectedPaperWidth(model)) {
    return 'threeInch'; // Width unknown: same fallback as the Swift app.
  }
  return isTwoInchModel(model) ? 'twoInch' : 'threeInch';
}
