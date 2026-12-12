import { code128Modules } from '../../../../utils/code128';
import type { MonoBitmap } from './png';
import { rasterizeTextBlocks } from './textRasterizer';

/** Bar height in dots (about 10 mm at 203 dpi, like the printer's own barcode height 5 mm × 2). */
const BAR_HEIGHT_DOTS = 80;
/** Gap between the bars and the human-readable text. */
const TEXT_GAP_DOTS = 4;

/**
 * Draws a Code 128 barcode with its human-readable text, centred in a bitmap `widthDots` wide.
 * Used on graphic-only printers (TSP100III, StarGraphic emulation), which can't print barcode
 * commands. Narrows the bars (down to 1 dot) when the code would not fit the width.
 */
export function rasterizeCode128(content: string, barDots: number, widthDots: number): MonoBitmap {
  const modules = code128Modules(content);
  const totalModules = modules.reduce((sum, width) => sum + width, 0);
  let dots = Math.max(1, barDots);
  while (dots > 1 && totalModules * dots > widthDots) {
    dots -= 1;
  }
  const barsWidth = Math.min(widthDots, totalModules * dots);
  const text = rasterizeTextBlocks([{ type: 'text', text: content, align: 'center' }], widthDots);
  const height = BAR_HEIGHT_DOTS + TEXT_GAP_DOTS + text.height;
  const bitmap: MonoBitmap = {
    width: widthDots,
    height,
    pixels: new Uint8Array(widthDots * height),
  };

  let x = Math.floor((widthDots - barsWidth) / 2);
  modules.forEach((width, index) => {
    const isBar = index % 2 === 0;
    for (let column = 0; column < width * dots; column += 1, x += 1) {
      if (isBar && x >= 0 && x < widthDots) {
        for (let y = 0; y < BAR_HEIGHT_DOTS; y += 1) {
          bitmap.pixels[y * widthDots + x] = 1;
        }
      }
    }
  });
  const textTop = BAR_HEIGHT_DOTS + TEXT_GAP_DOTS;
  bitmap.pixels.set(text.pixels, textTop * widthDots);
  return bitmap;
}
