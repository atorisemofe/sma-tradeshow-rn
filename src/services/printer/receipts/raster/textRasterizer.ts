import type { ReceiptAlignment, TextBlock } from '../receiptModel';
import {
  BOLD_GLYPHS_BASE64,
  FIRST_CHAR_CODE,
  GLYPH_HEIGHT,
  GLYPH_WIDTH,
  LAST_CHAR_CODE,
  REGULAR_GLYPHS_BASE64,
} from './bitmapFont';
import { fromBase64, type MonoBitmap } from './png';

/**
 * Renders receipt text blocks into a monochrome bitmap.
 *
 * Used for graphic-only printers (TSP100III series, StarGraphic emulation), which cannot print
 * text commands. Glyphs use Star "Font A" metrics (12×24 dots), so the character-per-line limits
 * of the text templates apply unchanged. Supports alignment, bold, underline, invert and
 * magnification, and continues text across blocks until a newline (same as printer text mode).
 */

const BYTES_PER_GLYPH = (GLYPH_WIDTH * GLYPH_HEIGHT) / 8;
/** Row (from the top of a cell) where underlines are drawn. */
const UNDERLINE_ROW = 20;

let regularGlyphs: Uint8Array | null = null;
let boldGlyphs: Uint8Array | null = null;

function glyphs(bold: boolean): Uint8Array {
  if (bold) {
    boldGlyphs ??= fromBase64(BOLD_GLYPHS_BASE64);
    return boldGlyphs;
  }
  regularGlyphs ??= fromBase64(REGULAR_GLYPHS_BASE64);
  return regularGlyphs;
}

interface Segment {
  text: string;
  bold: boolean;
  underline: boolean;
  invert: boolean;
  scaleX: number;
  scaleY: number;
}

interface Line {
  align: ReceiptAlignment;
  segments: Segment[];
}

function clampScale(value: number | undefined): number {
  return Math.min(6, Math.max(1, Math.round(value ?? 1)));
}

/** Splits blocks into printed lines, carrying text across blocks until a newline. */
export function layoutLines(blocks: readonly TextBlock[]): Line[] {
  const lines: Line[] = [];
  let current: Line | null = null;

  for (const block of blocks) {
    const style = {
      bold: block.bold ?? false,
      underline: block.underline ?? false,
      invert: block.invert ?? false,
      scaleX: clampScale(block.magnification?.width),
      scaleY: clampScale(block.magnification?.height),
    };
    const pieces = block.text.split('\n');
    pieces.forEach((piece, index) => {
      const endsLine = index < pieces.length - 1;
      if (current === null) {
        if (piece.length === 0 && !endsLine) {
          return; // Trailing "\n": the next line takes its alignment from the next block.
        }
        current = { align: block.align ?? 'left', segments: [] };
      }
      if (piece.length > 0) {
        current.segments.push({ text: piece, ...style });
      }
      if (endsLine) {
        if (current.segments.length === 0) {
          // Empty line keeps the height of the block's font size.
          current.segments.push({ text: '', ...style });
        }
        lines.push(current);
        current = null;
      }
    });
  }
  const last = current as Line | null;
  if (last !== null && last.segments.length > 0) {
    lines.push(last);
  }
  return lines;
}

function lineWidth(line: Line): number {
  return line.segments.reduce(
    (total, segment) => total + segment.text.length * GLYPH_WIDTH * segment.scaleX,
    0,
  );
}

function lineHeight(line: Line): number {
  return Math.max(...line.segments.map(segment => segment.scaleY)) * GLYPH_HEIGHT;
}

function drawGlyph(
  target: MonoBitmap,
  charCode: number,
  originX: number,
  originY: number,
  segment: Segment,
): void {
  const code = charCode >= FIRST_CHAR_CODE && charCode <= LAST_CHAR_CODE ? charCode : 0x3f; // '?'
  const table = glyphs(segment.bold);
  const glyphOffset = (code - FIRST_CHAR_CODE) * BYTES_PER_GLYPH;
  const cellWidth = GLYPH_WIDTH * segment.scaleX;
  const cellHeight = GLYPH_HEIGHT * segment.scaleY;

  for (let cellY = 0; cellY < cellHeight; cellY += 1) {
    const y = originY + cellY;
    if (y < 0 || y >= target.height) {
      continue;
    }
    const glyphY = Math.floor(cellY / segment.scaleY);
    for (let cellX = 0; cellX < cellWidth; cellX += 1) {
      const x = originX + cellX;
      if (x < 0 || x >= target.width) {
        continue;
      }
      const glyphX = Math.floor(cellX / segment.scaleX);
      const bitIndex = glyphY * GLYPH_WIDTH + glyphX;
      const byte = table[glyphOffset + (bitIndex >> 3)] ?? 0;
      let on = (byte & (0x80 >> (bitIndex & 7))) !== 0;
      if (segment.underline && glyphY === UNDERLINE_ROW) {
        on = true;
      }
      if (segment.invert) {
        on = !on;
      }
      if (on) {
        target.pixels[y * target.width + x] = 1;
      }
    }
  }
}

/**
 * Rasterizes text blocks into a bitmap `widthDots` wide.
 * Characters beyond the width are clipped (templates already wrap to the layout width).
 */
export function rasterizeTextBlocks(blocks: readonly TextBlock[], widthDots: number): MonoBitmap {
  const lines = layoutLines(blocks);
  const height = Math.max(
    1,
    lines.reduce((total, line) => total + lineHeight(line), 0),
  );
  const bitmap: MonoBitmap = {
    width: widthDots,
    height,
    pixels: new Uint8Array(widthDots * height),
  };

  let top = 0;
  for (const line of lines) {
    const currentLineHeight = lineHeight(line);
    const width = lineWidth(line);
    let x =
      line.align === 'center'
        ? Math.max(0, Math.floor((widthDots - width) / 2))
        : line.align === 'right'
        ? Math.max(0, widthDots - width)
        : 0;
    for (const segment of line.segments) {
      const glyphHeight = GLYPH_HEIGHT * segment.scaleY;
      const y = top + currentLineHeight - glyphHeight; // bottom-align mixed sizes on the baseline
      for (let index = 0; index < segment.text.length; index += 1) {
        drawGlyph(bitmap, segment.text.charCodeAt(index), x, y, segment);
        x += GLYPH_WIDTH * segment.scaleX;
      }
    }
    top += currentLineHeight;
  }
  return bitmap;
}
