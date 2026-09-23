/**
 * Paper width helpers.
 *
 * The legacy StarPRNT SDK reported `detectedPaperWidth` as codes (0 = 80 mm, 1 = 58 mm, 2 = 39 mm, 3 = 25 mm).
 * StarXpand reports a number whose unit is not documented; it is expected to be millimetres.
 * Both encodings are accepted here so the layout logic keeps working either way.
 * TODO(hardware): confirm the value on an mC-Label3 with 80/58/39/25 mm media (Phase 1 note A3).
 */

// Legacy code 0 (80 mm) is ambiguous with "unknown", so 0 and negative values are treated as unknown.
const LEGACY_CODE_TO_MM: Readonly<Record<number, number>> = { 1: 58, 2: 39, 3: 25 };

/** Normalises the SDK value to millimetres, or `undefined` when unknown. */
export function normalizePaperWidthMm(raw: number | null | undefined): number | undefined {
  if (raw === undefined || raw === null || Number.isNaN(raw) || raw <= 0) {
    return undefined;
  }
  if (Number.isInteger(raw) && raw in LEGACY_CODE_TO_MM) {
    return LEGACY_CODE_TO_MM[raw];
  }
  return raw;
}

/** Formats a width for display ("58 mm"). */
export function formatPaperWidth(mm: number): string {
  return `${Math.round(mm)} mm`;
}
