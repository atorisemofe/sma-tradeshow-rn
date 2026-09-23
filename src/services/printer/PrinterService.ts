import {
  StarConnectionSettings,
  StarDeviceDiscoveryManagerFactory,
  StarPrinter,
  StarPrinterEmulation,
  type StarDeviceDiscoveryManager,
} from 'react-native-star-io10';
import sdkPackage from 'react-native-star-io10/package.json';
import { appConfig } from '../../config/appConfig';
import type {
  DiscoveryOptions,
  DrawerChannel,
  PrintJob,
  PrinterDescriptor,
  PrinterError,
  PrinterResult,
  PrinterStatusSnapshot,
} from '../../types/printer';
import { isGraphicOnlyModel, usesDetectedPaperWidth } from '../../utils/printerModels';
import { ensurePrinterPermissions } from '../permissions';
import { descriptorKey, toDescriptor, toSdkInterface } from './descriptorMapper';
import { mapError } from './errorMapper';
import {
  buildDrawerCommands,
  buildReceiptCommands,
  type RenderOptions,
} from './receipts/commandBuilder';
import { selectReceiptLayout } from './receipts/layoutSelector';
import { PRINTABLE_DOTS } from './receipts/textLayout';
import type { ReceiptLayout } from '../../types/printer';
import { buildConnectionTestReceipt, buildSampleReceipt } from './receipts/sampleReceipts';
import { mapStatus } from './statusMapper';

function ok<T>(value: T): PrinterResult<T> {
  return { ok: true, value };
}

function fail<T>(error: PrinterError): PrinterResult<T> {
  return { ok: false, error };
}

const PERMISSION_DENIED: PrinterError = {
  code: 'permissionDenied',
  detail: 'Required Bluetooth runtime permission was not granted.',
};

/**
 * Rendering options for an open printer. Graphic-only printers are detected from the model and,
 * as a fallback, from the emulation the SDK reports after `open()`.
 */
function renderOptionsFor(
  printer: StarPrinter,
  descriptor: PrinterDescriptor,
  layout: ReceiptLayout,
): RenderOptions {
  const graphicOnly =
    isGraphicOnlyModel(descriptor.model) ||
    printer.information?.emulation === StarPrinterEmulation.StarGraphic;
  return {
    textAsImage: graphicOnly,
    includeCodes: !graphicOnly,
    printableDots: PRINTABLE_DOTS[layout],
  };
}

/** Runs a cleanup step and swallows its error (close/dispose must never mask the real result). */
async function quietly(step: () => Promise<void>): Promise<void> {
  try {
    await step();
  } catch {
    // Intentionally ignored: the connection is being torn down.
  }
}

/**
 * The single gateway to react-native-star-io10 (StarXpand SDK).
 *
 * Rules:
 * - Nothing outside `src/services/printer` imports the SDK (enforced by ESLint).
 * - Every public method resolves to a `PrinterResult`; SDK exceptions never escape.
 * - Connections are short-lived (open → work → close → dispose), like the Swift app's
 *   getPort/releasePort pattern. This is the most robust choice when several tablets share
 *   printers at a trade show (LAN printers accept one host at a time).
 * - Operations on the same printer are serialised with a per-printer lock.
 */
export class PrinterService {
  private readonly locks = new Map<string, Promise<unknown>>();
  /** Incremented for every discovery request and every stop; stale runs compare against it. */
  private discoveryGeneration = 0;
  private activeDiscovery: StarDeviceDiscoveryManager | null = null;
  private finishActiveDiscovery: (() => void) | null = null;

  /**
   * Discovers printers on the requested interfaces.
   * Requests Android Bluetooth permissions first when needed. Starting a new discovery stops the
   * previous one; `stopDiscovery()` also cancels a discovery that is still starting up
   * (e.g. while the Android permission dialog is showing).
   *
   * @param options.interfaces Interfaces to search (legacy "ALL:" = all four).
   * @param options.timeoutMs Discovery duration in milliseconds.
   * @param options.onFound Optional callback for each newly found printer (for progressive UI).
   * @returns All unique printers found, in discovery order.
   */
  async discoverPrinters(options: DiscoveryOptions): Promise<PrinterResult<PrinterDescriptor[]>> {
    await this.stopDiscovery();
    const generation = ++this.discoveryGeneration;
    const isCurrent = (): boolean => generation === this.discoveryGeneration;

    if (!(await ensurePrinterPermissions(options.interfaces))) {
      return fail(PERMISSION_DENIED);
    }

    const found = new Map<string, PrinterDescriptor>();
    let manager: StarDeviceDiscoveryManager | null = null;
    try {
      if (!isCurrent()) {
        return ok([]); // Cancelled while waiting for permissions.
      }
      manager = await StarDeviceDiscoveryManagerFactory.create(
        options.interfaces.map(toSdkInterface),
      );
      if (!isCurrent()) {
        return ok([]); // Cancelled while the native manager was being created.
      }
      manager.discoveryTime = options.timeoutMs;

      const finished = new Promise<void>(resolve => {
        this.finishActiveDiscovery = resolve;
      });
      const finish = this.finishActiveDiscovery;
      manager.onDiscoveryFinished = () => finish?.();
      manager.onPrinterFound = printer => {
        const descriptor = toDescriptor(printer);
        if (!descriptor || !isCurrent()) {
          return;
        }
        const key = descriptorKey(descriptor);
        if (!found.has(key)) {
          found.set(key, descriptor);
          options.onFound?.(descriptor);
        }
      };

      this.activeDiscovery = manager;
      await manager.startDiscovery();
      await finished;
      return ok([...found.values()]);
    } catch (error) {
      return fail(mapError(error));
    } finally {
      if (manager !== null && this.activeDiscovery === manager) {
        this.activeDiscovery = null;
        this.finishActiveDiscovery = null;
      }
    }
  }

  /**
   * Stops a running discovery, or cancels one that is still starting (no-op when idle).
   * The pending `discoverPrinters` call resolves with the printers found so far.
   */
  async stopDiscovery(): Promise<void> {
    this.discoveryGeneration += 1;
    const manager = this.activeDiscovery;
    const finish = this.finishActiveDiscovery;
    this.activeDiscovery = null;
    this.finishActiveDiscovery = null;
    if (manager) {
      await quietly(() => manager.stopDiscovery());
    }
    finish?.();
  }

  /**
   * Verifies that a printer is reachable and, optionally, prints the "Success!" receipt.
   * Used when a trade-show product is connected to a discovered printer.
   *
   * @param descriptor Printer to connect to.
   * @param options.printConfirmation Print the connection-success receipt (default `true`).
   * @returns The printer status at connection time.
   */
  async connectPrinter(
    descriptor: PrinterDescriptor,
    options: { printConfirmation?: boolean } = {},
  ): Promise<PrinterResult<PrinterStatusSnapshot>> {
    const printConfirmation = options.printConfirmation ?? true;
    return this.withPrinter(descriptor, async printer => {
      const status = mapStatus(await printer.getStatus());
      if (printConfirmation) {
        const layout = selectReceiptLayout(
          descriptor.model,
          'connectionTest',
          status.detectedPaperWidth,
        );
        await printer.print(
          await buildReceiptCommands(
            buildConnectionTestReceipt(descriptor, layout),
            renderOptionsFor(printer, descriptor, layout),
          ),
        );
      }
      return status;
    });
  }

  /**
   * Verifies that a standalone cash drawer (CD5 over USB, Android) can be opened, without printing
   * or opening it. Used when a trade-show cash drawer row is connected.
   *
   * @param descriptor Drawer to connect to (as found by `discoverPrinters`).
   */
  async connectDrawer(descriptor: PrinterDescriptor): Promise<PrinterResult<void>> {
    return this.withPrinter(descriptor, async () => undefined);
  }

  /**
   * Reads the current printer status (legacy `getParsedStatus`).
   *
   * @returns A status snapshot, or an error such as `notFound`/`communication` when offline.
   */
  async getStatus(descriptor: PrinterDescriptor): Promise<PrinterResult<PrinterStatusSnapshot>> {
    return this.withPrinter(descriptor, async printer => mapStatus(await printer.getStatus()));
  }

  /**
   * Prints a job. The SDK checks printer state before/after printing (legacy begin/endCheckedBlock)
   * and reports problems such as cover open or paper empty as an `unprintable` error with status.
   *
   * @param descriptor Target printer.
   * @param job What to print (sample receipt or connection test).
   */
  async print(descriptor: PrinterDescriptor, job: PrintJob): Promise<PrinterResult<void>> {
    return this.withPrinter(descriptor, async printer => {
      const paperWidth = usesDetectedPaperWidth(descriptor.model)
        ? mapStatus(await printer.getStatus()).detectedPaperWidth
        : undefined;

      const layout = selectReceiptLayout(
        descriptor.model,
        job.kind === 'connectionTest' ? 'connectionTest' : job.receipt,
        paperWidth,
      );
      const document =
        job.kind === 'connectionTest'
          ? buildConnectionTestReceipt(descriptor, layout)
          : buildSampleReceipt(
              job.receipt,
              layout,
              new Date(),
              // Label printers size the label from the media; other printers get a narrowed area.
              usesDetectedPaperWidth(descriptor.model)
                ? undefined
                : appConfig.printer.label39mmPrintableAreaMm,
            );

      await printer.print(
        await buildReceiptCommands(document, renderOptionsFor(printer, descriptor, layout)),
      );
    });
  }

  /**
   * Opens the cash drawer / triggers the external device connected to `channel`
   * (legacy `appendPeripheral(.no1/.no2)`; used for mPOP).
   * Also opens a standalone CD5 drawer connected over USB (Android): the same drawer command is sent
   * to the drawer itself, using channel 1.
   */
  async openDrawer(
    descriptor: PrinterDescriptor,
    channel: DrawerChannel,
  ): Promise<PrinterResult<void>> {
    return this.withPrinter(descriptor, async printer => {
      await printer.print(await buildDrawerCommands(channel));
    });
  }

  /** Version of react-native-star-io10 bundled in the app (replaces `SMPort.starIOVersion()`). */
  getSdkVersion(): string {
    return sdkPackage.version;
  }

  /**
   * Opens a short-lived connection, runs `operation`, and always closes/disposes the printer.
   * Serialised per printer so overlapping requests (e.g. status poll + drawer trigger) queue up.
   */
  private async withPrinter<T>(
    descriptor: PrinterDescriptor,
    operation: (printer: StarPrinter) => Promise<T>,
  ): Promise<PrinterResult<T>> {
    if (!(await ensurePrinterPermissions([descriptor.interfaceType]))) {
      return fail(PERMISSION_DENIED);
    }
    // A running discovery competes for the Bluetooth/LAN stack; stop it before connecting.
    await this.stopDiscovery();
    return this.runExclusive(descriptorKey(descriptor), async () => {
      const settings = new StarConnectionSettings();
      settings.interfaceType = toSdkInterface(descriptor.interfaceType);
      settings.identifier = descriptor.identifier;

      const printer = new StarPrinter(settings);
      printer.openTimeout = appConfig.printer.openTimeoutMs;
      try {
        await printer.open();
        return ok(await operation(printer));
      } catch (error) {
        return fail<T>(mapError(error));
      } finally {
        await quietly(() => printer.close());
        await quietly(() => printer.dispose());
      }
    });
  }

  private async runExclusive<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(key) ?? Promise.resolve();
    const current = previous.then(task, task);
    const tail = current.catch(() => undefined);
    this.locks.set(key, tail);
    try {
      return await current;
    } finally {
      if (this.locks.get(key) === tail) {
        this.locks.delete(key);
      }
    }
  }
}

/** App-wide instance. Hooks consume this; screens never do. */
export const printerService = new PrinterService();
