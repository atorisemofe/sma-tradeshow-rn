import { strings } from '../i18n/strings';
import type {
  ScaleComparator,
  ScaleDescriptor,
  ScaleError,
  ScaleReading,
  ScaleStatus,
  ScaleType,
  ScaleUnit,
} from '../types/scale';
import type { StatusTone } from './statusRows';

/** Display labels for SDK units (same table as both StarMgsIO sample apps). */
const UNIT_LABELS: Record<ScaleUnit, string> = {
  INVALID: '',
  MG: 'mg',
  G: 'g',
  KG: 'kg',
  CT: 'ct',
  MOM: 'mom',
  OZ: 'oz',
  LB: 'lb',
  OZT: 'ozt',
  DWT: 'dwt',
  GN: 'gr',
  TLH: 'tl',
  TLS: 'tl',
  TLT: 'tl',
  TO: 'tola',
  MSG: 'msg',
  BAT: 'bht',
  PCS: 'PCS',
  PERCENT: '%',
  COEFFICIENT: 'MUL',
};

export function getUnitLabel(unit: ScaleUnit): string {
  return UNIT_LABELS[unit];
}

/** Weight text with the scale's own number of decimals, e.g. "1.370". "—" for error readings. */
export function formatWeight(reading: Pick<ScaleReading, 'value' | 'decimals' | 'status'>): string {
  if (reading.status === 'ERROR' || !Number.isFinite(reading.value)) {
    return '—';
  }
  const decimals = Math.min(Math.max(Math.trunc(reading.decimals), 0), 6);
  return reading.value.toFixed(decimals);
}

/**
 * The scale family a catalog product expects, from its name
 * ("mG-T Series POS Scales" → MG-T, "mG-S322 Precision POS Scale" → MG-S).
 */
export function expectedScaleType(catalogItem: string): ScaleType {
  const name = catalogItem.toLowerCase();
  if (name.includes('mg-t')) {
    return 'MGTS';
  }
  if (name.includes('mg-s')) {
    return 'MGS';
  }
  return 'UNKNOWN';
}

/** Whether a discovered scale can be paired with a catalog product (unknown types are allowed). */
export function scaleMatchesCatalogItem(
  scale: Pick<ScaleDescriptor, 'scaleType'>,
  catalogItem: string,
): boolean {
  const expected = expectedScaleType(catalogItem);
  return expected === 'UNKNOWN' || scale.scaleType === 'UNKNOWN' || scale.scaleType === expected;
}

/** User-facing message for a scale error. */
export function getScaleErrorMessage(error: Pick<ScaleError, 'code'>): string {
  return strings.scaleErrors[error.code];
}

/** Colour tone for a reading status on Scale Output. */
export function scaleStatusTone(status: ScaleStatus): StatusTone {
  switch (status) {
    case 'STABLE':
      return 'good';
    case 'UNSTABLE':
      return 'warning';
    case 'ERROR':
      return 'bad';
    case 'INVALID':
      return 'neutral';
  }
}

/** Colour tone for an MG-S comparator result. */
export function comparatorTone(comparator: ScaleComparator): StatusTone {
  return comparator === 'OK' ? 'good' : 'warning';
}
