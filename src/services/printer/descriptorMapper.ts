import { InterfaceType, type StarPrinter } from 'react-native-star-io10';
import type { PrinterDescriptor, PrinterInterface } from '../../types/printer';
import { isPrinterModelId } from '../../utils/printerModels';

const TO_SDK: Record<PrinterInterface, InterfaceType> = {
  lan: InterfaceType.Lan,
  bluetooth: InterfaceType.Bluetooth,
  bluetoothLE: InterfaceType.BluetoothLE,
  usb: InterfaceType.Usb,
};

/** App interface → SDK `InterfaceType`. */
export function toSdkInterface(interfaceType: PrinterInterface): InterfaceType {
  return TO_SDK[interfaceType];
}

/** SDK `InterfaceType` → app interface (`undefined` for `Unknown`). */
export function fromSdkInterface(interfaceType: InterfaceType): PrinterInterface | undefined {
  switch (interfaceType) {
    case InterfaceType.Lan:
      return 'lan';
    case InterfaceType.Bluetooth:
      return 'bluetooth';
    case InterfaceType.BluetoothLE:
      return 'bluetoothLE';
    case InterfaceType.Usb:
      return 'usb';
    default:
      return undefined;
  }
}

/**
 * Builds a persistable descriptor from a discovered printer.
 * Returns `undefined` when the printer reports an unknown interface.
 */
export function toDescriptor(printer: StarPrinter): PrinterDescriptor | undefined {
  const interfaceType = fromSdkInterface(printer.connectionSettings.interfaceType);
  if (!interfaceType) {
    return undefined;
  }
  const information = printer.information;
  const modelValue = information?.model ?? 'Unknown';
  const lan = information?.detail.lan;
  return {
    interfaceType,
    identifier: printer.connectionSettings.identifier,
    model: isPrinterModelId(modelValue) ? modelValue : 'Unknown',
    macAddress: interfaceType === 'lan' ? lan?.macAddress ?? null : null,
    ipAddress: interfaceType === 'lan' ? lan?.ipAddress ?? null : null,
  };
}

/** Stable key for de-duplicating discovery results and serialising access to one printer. */
export function descriptorKey(
  descriptor: Pick<PrinterDescriptor, 'interfaceType' | 'identifier'>,
): string {
  return `${descriptor.interfaceType}:${descriptor.identifier}`;
}
