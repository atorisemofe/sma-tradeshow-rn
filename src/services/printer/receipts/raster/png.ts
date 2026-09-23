/**
 * Minimal 1-bit grayscale PNG encoder (no dependencies, pure TypeScript).
 * Uses uncompressed ("stored") deflate blocks: images are small 1-bit bitmaps, so compression
 * isn't worth a zlib dependency. Output decodes with UIImage (iOS) and BitmapFactory (Android).
 */

export interface MonoBitmap {
  width: number;
  height: number;
  /** One byte per pixel, row-major: 1 = black (printed), 0 = white. */
  pixels: Uint8Array;
}

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array, start: number, end: number): number {
  let crc = 0xffffffff;
  for (let index = start; index < end; index += 1) {
    crc = (CRC_TABLE[(crc ^ (bytes[index] ?? 0)) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (const byte of bytes) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

class ByteWriter {
  private buffer: Uint8Array;
  length = 0;

  constructor(capacity: number) {
    this.buffer = new Uint8Array(capacity);
  }

  private ensure(extra: number): void {
    if (this.length + extra <= this.buffer.length) {
      return;
    }
    const next = new Uint8Array(Math.max(this.buffer.length * 2, this.length + extra));
    next.set(this.buffer.subarray(0, this.length));
    this.buffer = next;
  }

  byte(value: number): void {
    this.ensure(1);
    this.buffer[this.length] = value & 0xff;
    this.length += 1;
  }

  uint16LE(value: number): void {
    this.byte(value);
    this.byte(value >>> 8);
  }

  uint32BE(value: number): void {
    this.byte(value >>> 24);
    this.byte(value >>> 16);
    this.byte(value >>> 8);
    this.byte(value);
  }

  bytes(values: Uint8Array): void {
    this.ensure(values.length);
    this.buffer.set(values, this.length);
    this.length += values.length;
  }

  ascii(text: string): void {
    for (let index = 0; index < text.length; index += 1) {
      this.byte(text.charCodeAt(index));
    }
  }

  result(): Uint8Array {
    return this.buffer.slice(0, this.length);
  }

  view(): Uint8Array {
    return this.buffer;
  }
}

function writeChunk(out: ByteWriter, type: string, data: Uint8Array): void {
  out.uint32BE(data.length);
  const typeStart = out.length;
  out.ascii(type);
  out.bytes(data);
  out.uint32BE(crc32(out.view(), typeStart, out.length));
}

/** Packs pixels into PNG scanlines (filter byte 0 + 1 bit per pixel, 1 = white in PNG grayscale). */
function scanlines(bitmap: MonoBitmap): Uint8Array {
  const rowBytes = Math.ceil(bitmap.width / 8);
  const raw = new Uint8Array((rowBytes + 1) * bitmap.height);
  for (let y = 0; y < bitmap.height; y += 1) {
    const rowStart = y * (rowBytes + 1);
    raw[rowStart] = 0; // filter: none
    for (let x = 0; x < bitmap.width; x += 1) {
      const black = bitmap.pixels[y * bitmap.width + x] === 1;
      if (!black) {
        const byteIndex = rowStart + 1 + (x >> 3);
        raw[byteIndex] = (raw[byteIndex] ?? 0) | (0x80 >> (x & 7));
      }
    }
    // Padding bits at the end of each row stay 0 (black) – they are outside the image width.
  }
  return raw;
}

/** zlib stream made of stored (uncompressed) deflate blocks. */
function zlibStored(data: Uint8Array): Uint8Array {
  const out = new ByteWriter(data.length + Math.ceil(data.length / 65535) * 5 + 6);
  out.byte(0x78);
  out.byte(0x01);
  let offset = 0;
  do {
    const size = Math.min(65535, data.length - offset);
    const isLast = offset + size >= data.length;
    out.byte(isLast ? 1 : 0);
    out.uint16LE(size);
    out.uint16LE(~size & 0xffff);
    out.bytes(data.subarray(offset, offset + size));
    offset += size;
  } while (offset < data.length);
  out.uint32BE(adler32(data));
  return out.result();
}

/** Encodes a monochrome bitmap as PNG bytes. */
export function encodeMonoPng(bitmap: MonoBitmap): Uint8Array {
  const header = new ByteWriter(13);
  header.uint32BE(bitmap.width);
  header.uint32BE(bitmap.height);
  header.byte(1); // bit depth
  header.byte(0); // color type: grayscale
  header.byte(0); // compression
  header.byte(0); // filter
  header.byte(0); // interlace

  const idat = zlibStored(scanlines(bitmap));
  const out = new ByteWriter(idat.length + 64);
  out.bytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  writeChunk(out, 'IHDR', header.result());
  writeChunk(out, 'IDAT', idat);
  writeChunk(out, 'IEND', new Uint8Array(0));
  return out.result();
}

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Standard base64 (no data-URI prefix), as expected by `ImageParameter`. */
export function toBase64(bytes: Uint8Array): string {
  let output = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index] ?? 0;
    const b = bytes[index + 1] ?? 0;
    const c = bytes[index + 2] ?? 0;
    const triple = (a << 16) | (b << 8) | c;
    output += BASE64_ALPHABET[(triple >> 18) & 63];
    output += BASE64_ALPHABET[(triple >> 12) & 63];
    output += index + 1 < bytes.length ? BASE64_ALPHABET[(triple >> 6) & 63] : '=';
    output += index + 2 < bytes.length ? BASE64_ALPHABET[triple & 63] : '=';
  }
  return output;
}

/** Decodes standard base64 into bytes (used for the bundled glyph data). */
export function fromBase64(text: string): Uint8Array {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let outIndex = 0;
  for (let index = 0; index < clean.length; index += 4) {
    const values = [0, 1, 2, 3].map(offset => {
      const char = clean[index + offset];
      return char === undefined ? -1 : BASE64_ALPHABET.indexOf(char);
    });
    const [v0 = 0, v1 = 0, v2 = -1, v3 = -1] = values;
    out[outIndex++] = (v0 << 2) | (v1 >> 4);
    if (v2 >= 0 && outIndex < out.length) {
      out[outIndex++] = ((v1 & 15) << 4) | (v2 >> 2);
    }
    if (v3 >= 0 && outIndex < out.length) {
      out[outIndex++] = ((v2 & 3) << 6) | v3;
    }
  }
  return out;
}
