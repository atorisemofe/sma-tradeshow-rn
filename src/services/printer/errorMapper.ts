import {
  StarIO10ArgumentError,
  StarIO10CommunicationError,
  StarIO10IllegalDeviceStateError,
  StarIO10InUseError,
  StarIO10InvalidOperationError,
  StarIO10NotFoundError,
  StarIO10UnprintableError,
  StarIO10UnsupportedModelError,
} from 'react-native-star-io10';
import type { PrinterError } from '../../types/printer';
import { mapStatus } from './statusMapper';

function describe(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  return String(error);
}

/**
 * Converts anything thrown by react-native-star-io10 into a typed `PrinterError`.
 * Order matters: specific subclasses are checked before generic ones.
 */
export function mapError(error: unknown): PrinterError {
  const detail = describe(error);
  if (error instanceof StarIO10UnprintableError) {
    const status = error.status;
    return status
      ? { code: 'unprintable', detail, status: mapStatus(status) }
      : { code: 'unprintable', detail };
  }
  if (error instanceof StarIO10InUseError) {
    return { code: 'inUse', detail };
  }
  if (error instanceof StarIO10NotFoundError) {
    return { code: 'notFound', detail };
  }
  if (error instanceof StarIO10CommunicationError) {
    return { code: 'communication', detail };
  }
  if (error instanceof StarIO10UnsupportedModelError) {
    return { code: 'unsupportedModel', detail };
  }
  if (error instanceof StarIO10IllegalDeviceStateError) {
    return { code: 'illegalState', detail };
  }
  if (error instanceof StarIO10InvalidOperationError) {
    return { code: 'invalidOperation', detail };
  }
  if (error instanceof StarIO10ArgumentError) {
    return { code: 'argument', detail };
  }
  return { code: 'unknown', detail };
}
