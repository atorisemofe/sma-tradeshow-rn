/* eslint-disable no-bitwise -- UTF-8 decoding is bit manipulation by definition. */
/**
 * Decodes UTF-8 bytes (as delivered by the printer SDK's input-device events; signed or unsigned). Invalid sequences fall
 * back to Latin-1 for the whole buffer, so a scanner in a non-UTF-8 code page still produces text.
 */
export function decodeBytes(input: readonly number[]): string {
  // Android's bridge delivers Java bytes as signed values (-128…127).
  const bytes = input.map(byte => byte & 0xff);
  let text = '';
  for (let index = 0; index < bytes.length; ) {
    const first = bytes[index] ?? 0;
    const size = first < 0x80 ? 1 : first >= 0xf0 ? 4 : first >= 0xe0 ? 3 : first >= 0xc0 ? 2 : 0;
    if (size === 0 || index + size > bytes.length) {
      return latin1(bytes);
    }
    let codePoint = size === 1 ? first : first & (0xff >> (size + 1));
    for (let offset = 1; offset < size; offset += 1) {
      const next = bytes[index + offset] ?? 0;
      if ((next & 0xc0) !== 0x80) {
        return latin1(bytes);
      }
      codePoint = (codePoint << 6) | (next & 0x3f);
    }
    text += String.fromCodePoint(codePoint);
    index += size;
  }
  return text;
}

function latin1(bytes: readonly number[]): string {
  return bytes.map(byte => String.fromCharCode(byte & 0xff)).join('');
}

/**
 * Splits scanner output into complete scans. Scanners end each scan with CR and/or LF; text after
 * the last terminator is returned as `rest` (kept until more data or a timeout flushes it).
 */
export function splitScans(buffer: string): { scans: string[]; rest: string } {
  const parts = buffer.split(/\r\n|\r|\n/);
  const rest = parts.pop() ?? '';
  return { scans: parts.map(part => part.replace(/\0/g, '').trim()).filter(Boolean), rest };
}
