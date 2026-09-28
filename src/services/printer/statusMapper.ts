import {
  DrawerOpenedMethod as SdkDrawerOpenedMethod,
  type StarPrinterStatus,
} from 'react-native-star-io10';
import type { DrawerOpenedMethod, PrinterStatusSnapshot } from '../../types/printer';

function mapOpenedMethod(value: SdkDrawerOpenedMethod | undefined): DrawerOpenedMethod | undefined {
  switch (value) {
    case SdkDrawerOpenedMethod.ByHand:
      return 'byHand';
    case SdkDrawerOpenedMethod.ByCommand:
      return 'byCommand';
    default:
      return undefined;
  }
}

/**
 * Converts the SDK status object into the app's plain snapshot type.
 *
 * Note: `status.detail` is the plain object returned by the native module, and fields a model does
 * not support arrive as `null` (not `undefined`) on both platforms. They are normalised to
 * `undefined` here so the rest of the app has a single "not reported" value.
 */
export function mapStatus(status: StarPrinterStatus): PrinterStatusSnapshot {
  const detail = status.detail;
  return {
    hasError: status.hasError,
    coverOpen: status.coverOpen,
    paperEmpty: status.paperEmpty,
    paperNearEmpty: status.paperNearEmpty,
    drawerOpenCloseSignal: status.drawerOpenCloseSignal,
    paperPresent: detail.paperPresent ?? undefined,
    drawer1OpenCloseSignal: detail.drawer1OpenCloseSignal ?? undefined,
    drawer2OpenCloseSignal: detail.drawer2OpenCloseSignal ?? undefined,
    drawer3OpenCloseSignal: detail.drawer3OpenCloseSignal ?? undefined,
    drawer4OpenCloseSignal: detail.drawer4OpenCloseSignal ?? undefined,
    drawer1OpenedMethod: mapOpenedMethod(detail.drawer1OpenedMethod ?? undefined),
    drawer2OpenedMethod: mapOpenedMethod(detail.drawer2OpenedMethod ?? undefined),
    externalDevice1Connected: detail.externalDevice1Connected ?? undefined,
    externalDevice2Connected: detail.externalDevice2Connected ?? undefined,
    externalDevice3Connected: detail.externalDevice3Connected ?? undefined,
    externalDevice4Connected: detail.externalDevice4Connected ?? undefined,
    detectedPaperWidth: detail.detectedPaperWidth ?? undefined,
  };
}
