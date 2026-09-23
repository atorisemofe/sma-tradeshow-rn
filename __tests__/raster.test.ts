import { inflateSync } from 'zlib';
import { encodeMonoPng, fromBase64, toBase64 } from '../src/services/printer/receipts/raster/png';
import {
  layoutLines,
  rasterizeTextBlocks,
} from '../src/services/printer/receipts/raster/textRasterizer';
import { buildSampleReceipt } from '../src/services/printer/receipts/sampleReceipts';
import { PRINTABLE_DOTS } from '../src/services/printer/receipts/textLayout';
import type { TextBlock } from '../src/services/printer/receipts/receiptModel';

function inkColumns(bitmap: { width: number; height: number; pixels: Uint8Array }): number[] {
  const columns: number[] = [];
  for (let x = 0; x < bitmap.width; x += 1) {
    for (let y = 0; y < bitmap.height; y += 1) {
      if (bitmap.pixels[y * bitmap.width + x] === 1) {
        columns.push(x);
        break;
      }
    }
  }
  return columns;
}

describe('PNG encoder', () => {
  it('produces a valid 1-bit grayscale PNG with a correct zlib stream', () => {
    const pixels = new Uint8Array(20 * 3);
    pixels[0] = 1;
    const png = encodeMonoPng({ width: 20, height: 3, pixels });
    expect(Array.from(png.slice(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const view = new DataView(png.buffer);
    expect(view.getUint32(16)).toBe(20); // IHDR width
    expect(view.getUint32(20)).toBe(3); // IHDR height
    const idatLength = view.getUint32(33);
    const idat = png.slice(41, 41 + idatLength);
    const raw = inflateSync(Buffer.from(idat)); // throws on bad deflate or adler32
    expect(raw.length).toBe((1 + 3) * 3); // filter byte + 3 bytes per 20-px row
    expect(raw[1]).toBe(0x7f); // first pixel black (0), rest of the byte white (1)
  });

  it('round-trips base64', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253]);
    expect(Array.from(fromBase64(toBase64(bytes)))).toEqual(Array.from(bytes));
    expect(toBase64(new Uint8Array([77, 97, 110]))).toBe('TWFu');
  });
});

describe('text rasterizer', () => {
  it('continues text across blocks until a newline', () => {
    const blocks: TextBlock[] = [
      { type: 'text', text: 'Within ' },
      { type: 'text', text: '30 days', underline: true },
      { type: 'text', text: '\nnext line\n' },
    ];
    const lines = layoutLines(blocks);
    expect(lines).toHaveLength(2);
    expect(lines[0]?.segments.map(segment => segment.text)).toEqual(['Within ', '30 days']);
  });

  it('takes the alignment of each line from the block that starts it', () => {
    const lines = layoutLines([
      { type: 'text', text: 'left\n' },
      { type: 'text', text: 'middle\n', align: 'center' },
      { type: 'text', text: 'after\n' },
    ]);
    expect(lines.map(line => line.align)).toEqual(['left', 'center', 'left']);
  });

  it('centers and right-aligns lines', () => {
    const centered = rasterizeTextBlocks([{ type: 'text', text: 'AB\n', align: 'center' }], 120);
    const columns = inkColumns(centered);
    expect(Math.min(...columns)).toBeGreaterThanOrEqual(48); // (120 - 24) / 2
    const right = rasterizeTextBlocks([{ type: 'text', text: 'AB\n', align: 'right' }], 120);
    expect(Math.min(...inkColumns(right))).toBeGreaterThanOrEqual(96);
  });

  it('doubles size with magnification', () => {
    const normal = rasterizeTextBlocks([{ type: 'text', text: 'X\n' }], 100);
    const double = rasterizeTextBlocks(
      [{ type: 'text', text: 'X\n', magnification: { width: 2, height: 2 } }],
      100,
    );
    expect(double.height).toBe(normal.height * 2);
  });

  it('renders a full retail receipt at printer width', () => {
    const document = buildSampleReceipt('retail', 'threeInch', new Date(2026, 8, 23), undefined);
    const textBlocks = document.blocks.filter((block): block is TextBlock => block.type === 'text');
    const bitmap = rasterizeTextBlocks(textBlocks, PRINTABLE_DOTS.threeInch);
    expect(bitmap.width).toBe(576);
    expect(bitmap.height).toBeGreaterThan(24 * 20);
    expect(bitmap.pixels.some(pixel => pixel === 1)).toBe(true);
  });
});
