import { strings } from '../i18n/strings';
import type { DrawerOpenedMethod, PrinterStatusSnapshot } from '../types/printer';
import { formatPaperWidth, normalizePaperWidthMm } from './paperWidth';

/** Colour intent of a status value (mapped to theme colours by the StatusRow component). */
export type StatusTone = 'good' | 'warning' | 'bad' | 'neutral';

export interface StatusRowModel {
  key: string;
  label: string;
  value: string;
  tone: StatusTone;
}

const { rows: labels, values } = strings.deviceStatus;

function openedMethodLabel(
  method: DrawerOpenedMethod | undefined,
  deviceConnected: boolean | undefined,
): string {
  if (!deviceConnected || method === undefined) {
    return values.unknown;
  }
  return method === 'byCommand' ? values.command : values.manual;
}

/**
 * Converts a status snapshot into the rows shown on Device Status.
 *
 * Differences from the Swift app (Phase 1, B2/B3):
 * - rows are shown for every field the printer reports, not only for a hard-coded model list;
 * - "Drawer 1 Open Method" now reads drawer 1 (Swift read drawer 2 for both).
 */
export function buildStatusRows(status: PrinterStatusSnapshot): StatusRowModel[] {
  const rows: StatusRowModel[] = [];

  rows.push({
    key: 'cashDrawer',
    label: labels.cashDrawer,
    value: status.drawerOpenCloseSignal ? values.open : values.closed,
    tone: status.drawerOpenCloseSignal ? 'bad' : 'good',
  });

  if (status.externalDevice1Connected !== undefined) {
    rows.push({
      key: 'externalDevice1',
      label: labels.externalDevice1,
      value: status.externalDevice1Connected ? values.connected : values.disconnected,
      tone: status.externalDevice1Connected ? 'good' : 'bad',
    });
    rows.push({
      key: 'drawer1OpenMethod',
      label: labels.drawer1OpenMethod,
      value: openedMethodLabel(status.drawer1OpenedMethod, status.externalDevice1Connected),
      tone: 'neutral',
    });
  }

  if (status.externalDevice2Connected !== undefined) {
    rows.push({
      key: 'externalDevice2',
      label: labels.externalDevice2,
      value: status.externalDevice2Connected ? values.connected : values.disconnected,
      tone: status.externalDevice2Connected ? 'good' : 'bad',
    });
    rows.push({
      key: 'drawer2OpenMethod',
      label: labels.drawer2OpenMethod,
      value: openedMethodLabel(status.drawer2OpenedMethod, status.externalDevice2Connected),
      tone: 'neutral',
    });
  }

  rows.push({
    key: 'cover',
    label: labels.cover,
    value: status.coverOpen ? values.open : values.closed,
    tone: status.coverOpen ? 'bad' : 'good',
  });

  const widthMm = normalizePaperWidthMm(status.detectedPaperWidth);
  if (widthMm !== undefined && widthMm > 0) {
    rows.push({
      key: 'paperWidth',
      label: labels.paperWidth,
      value: formatPaperWidth(widthMm),
      tone: 'neutral',
    });
  }

  if (status.paperPresent !== undefined) {
    rows.push({
      key: 'paperPresent',
      label: labels.paperPresent,
      value: status.paperPresent ? values.paperPresent : values.paperNotPresent,
      tone: status.paperPresent ? 'good' : 'bad',
    });
  }

  if (status.paperEmpty) {
    rows.push({ key: 'paper', label: labels.paper, value: values.paperEnd, tone: 'bad' });
  } else if (status.paperNearEmpty) {
    rows.push({ key: 'paper', label: labels.paper, value: values.paperNearEnd, tone: 'warning' });
  } else {
    rows.push({ key: 'paper', label: labels.paper, value: values.paperReady, tone: 'good' });
  }

  return rows;
}
