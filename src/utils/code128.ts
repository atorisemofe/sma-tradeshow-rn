/**
 * Code 128 encoder (pure TypeScript), used where the app draws a barcode itself:
 * - the POS barcode sheet on screen (rows of bars),
 * - receipts on graphic-only printers (TSP100III), which can't print barcode commands.
 *
 * Digit runs use code set C (two digits per symbol); everything else code set B. An odd-length
 * number is encoded as set C for the even prefix plus the last digit in set B, which keeps EAN-13
 * numbers short enough for 2" paper.
 */

/** Bar/space widths (in modules) for symbol values 0–106; 106 is the stop pattern. */
// prettier-ignore
const PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

const START_B = 104;
const START_C = 105;
const CODE_B = 100;
const STOP = 106;

/** Exposed for tests. */
export const CODE128_PATTERNS = PATTERNS;

/**
 * Symbol values for `data` (start, data, checksum, stop).
 * @throws when `data` has characters outside printable ASCII (32–126).
 */
export function code128Values(data: string): number[] {
  for (const char of data) {
    const code = char.charCodeAt(0);
    if (code < 32 || code > 126) {
      throw new Error(`Code 128: unsupported character "${char}"`);
    }
  }
  const values: number[] = [];
  const allDigits = /^\d+$/.test(data) && data.length >= 4;
  if (allDigits) {
    const evenLength = data.length - (data.length % 2);
    values.push(START_C);
    for (let index = 0; index < evenLength; index += 2) {
      values.push(Number(data.slice(index, index + 2)));
    }
    if (evenLength < data.length) {
      values.push(CODE_B, data.charCodeAt(evenLength) - 32);
    }
  } else {
    values.push(START_B);
    for (const char of data) {
      values.push(char.charCodeAt(0) - 32);
    }
  }
  const checksum = values.reduce((sum, value, index) => sum + value * Math.max(1, index), 0) % 103;
  return [...values, checksum, STOP];
}

/**
 * Module widths, alternating bar / space, starting with a bar (quiet zones not included).
 * Total width in modules = sum of the array.
 */
export function code128Modules(data: string): number[] {
  return code128Values(data).flatMap(value =>
    (PATTERNS[value] ?? '').split('').map(width => Number(width)),
  );
}
