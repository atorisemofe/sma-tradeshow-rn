import type { PrinterInterface, PrinterModelId } from '../types/printer';

const MODEL_IDS: readonly PrinterModelId[] = [
  'Unknown',
  'TSP650II',
  'TSP700II',
  'TSP800II',
  'TSP100LAN',
  'TSP100IIU_Plus',
  'TSP100ECO',
  'TSP100IIIW',
  'TSP100IIILAN',
  'TSP100IIIBI',
  'TSP100IIIU',
  'TSP100IV',
  'TSP100IV_SK',
  'mPOP',
  'mC_Print2',
  'mC_Print3',
  'mC_Label2',
  'mC_Label3',
  'SM_S210i',
  'SM_S230i',
  'SM_T300',
  'SM_T300i',
  'SM_T400i',
  'SM_L200',
  'SM_L300',
  'BSC10',
  'BSC10II',
  'TSP043',
  'SP700',
  'TUP500',
  'SK1_2xx',
  'SK1_3xx',
  'CD5',
  'mC_Connect_Drawer',
];

/** Human-readable model names shown in lists and on receipts. */
const DISPLAY_NAMES: Record<PrinterModelId, string> = {
  Unknown: 'Unknown printer',
  TSP650II: 'TSP650II',
  TSP700II: 'TSP700II',
  TSP800II: 'TSP800II',
  TSP100LAN: 'TSP100LAN',
  TSP100IIU_Plus: 'TSP100IIU+',
  TSP100ECO: 'TSP100ECO',
  TSP100IIIW: 'TSP143IIIW',
  TSP100IIILAN: 'TSP143III LAN',
  TSP100IIIBI: 'TSP143IIIBI',
  TSP100IIIU: 'TSP143IIIU',
  TSP100IV: 'TSP143IV',
  TSP100IV_SK: 'TSP143IV SK',
  mPOP: 'mPOP',
  mC_Print2: 'mC-Print2',
  mC_Print3: 'mC-Print3',
  mC_Label2: 'mC-Label2',
  mC_Label3: 'mC-Label3',
  SM_S210i: 'SM-S210i',
  SM_S230i: 'SM-S230i',
  SM_T300: 'SM-T300',
  SM_T300i: 'SM-T300i',
  SM_T400i: 'SM-T400i',
  SM_L200: 'SM-L200',
  SM_L300: 'SM-L300',
  BSC10: 'BSC10',
  BSC10II: 'BSC10II',
  TSP043: 'TSP043',
  SP700: 'SP700',
  TUP500: 'TUP500',
  SK1_2xx: 'SK1-2xx',
  SK1_3xx: 'SK1-3xx',
  CD5: 'CD5',
  mC_Connect_Drawer: 'mC-Connect Drawer',
};

/**
 * Which catalog items (by `CatalogProduct.item`) each SDK model can satisfy.
 * Replaces the Swift `ModelPortName`/`PrinterModel` string tables that matched legacy port names.
 */
const CATALOG_MATCHES: Partial<Record<PrinterModelId, readonly string[]>> = {
  mC_Print2: ['mC-Print2'],
  mC_Print3: ['mC-Print3'],
  mC_Label2: ['mC-Label2'],
  mC_Label3: ['mC-Label3'],
  mPOP: ['mPOP®'],
  TSP100IIIW: ['TSP143III'],
  TSP100IIILAN: ['TSP143III'],
  TSP100IIIBI: ['TSP143III'],
  TSP100IIIU: ['TSP143III'],
  TSP100IV: ['TSP143IV', 'TSP143IV-UEWB'],
  TSP100IV_SK: ['TSP143IV SK', 'TSP143IV-UEWB SK'],
  TSP650II: ['TSP654II', 'TSP654IISK'],
  TSP700II: ['TSP743II'],
  TSP800II: ['TSP847II', 'TSP847IIRx'],
  SP700: ['SP742'],
  SM_L200: ['SM-L200'],
  SM_S230i: ['SM-S230'],
  SM_T300: ['SM-T300'],
  SM_T300i: ['SM-T300'],
  SM_T400i: ['SM-T400'],
  SK1_2xx: ['SK1-211', 'SK1-221'],
  SK1_3xx: ['SK1-311', 'SK1-311 SK Linerless Label', 'SK1-321'],
  CD5: ['Max Series Cash Drawers - CD5'],
  mC_Connect_Drawer: ['mC-Connect Drawer'],
};

/** Models with a 2-inch (58 mm) print head. mC-Label2 added vs. the Swift list (max width 2"). */
const TWO_INCH_MODELS: ReadonlySet<PrinterModelId> = new Set<PrinterModelId>([
  'mC_Print2',
  'mC_Label2',
  'mPOP',
  'SM_L200',
  'SM_S210i',
  'SM_S230i',
]);

/**
 * Graphic-only printers (StarGraphic emulation): they print images, not text or code commands.
 * Receipts for these models are rasterized before printing.
 */
const GRAPHIC_ONLY_MODELS: ReadonlySet<PrinterModelId> = new Set<PrinterModelId>([
  'TSP100IIIW',
  'TSP100IIILAN',
  'TSP100IIIBI',
  'TSP100IIIU',
  'TSP100IIU_Plus',
  'TSP100ECO',
  'TSP100LAN',
]);

/** True for printers that can only print raster graphics (e.g. TSP100III series). */
export function isGraphicOnlyModel(model: PrinterModelId): boolean {
  return GRAPHIC_ONLY_MODELS.has(model);
}

/** Type guard for values coming from the SDK or from persisted storage. */
export function isPrinterModelId(value: string): value is PrinterModelId {
  return (MODEL_IDS as readonly string[]).includes(value);
}

/** Returns a display name such as "mC-Print3" for a model id. */
export function getModelDisplayName(model: PrinterModelId): string {
  return DISPLAY_NAMES[model];
}

/** True when a discovered printer model is the product the trade-show row represents. */
export function matchesCatalogItem(model: PrinterModelId, catalogItem: string): boolean {
  return CATALOG_MATCHES[model]?.includes(catalogItem) ?? false;
}

/** Printer models a catalog item can be (e.g. "TSP143III" → the four TSP100III variants). */
export function modelsForCatalogItem(catalogItem: string): PrinterModelId[] {
  return MODEL_IDS.filter(model => matchesCatalogItem(model, catalogItem));
}

/** True for printers that need the 2-inch receipt layout. */
export function isTwoInchModel(model: PrinterModelId): boolean {
  return TWO_INCH_MODELS.has(model);
}

/** True for printers that report a detected paper width and should use it for layout. */
export function usesDetectedPaperWidth(model: PrinterModelId): boolean {
  return model === 'mC_Label3';
}

/** mPOP is a printer + cash drawer combo; the drawer can be opened from Device Status. */
export function hasBuiltInDrawer(model: PrinterModelId): boolean {
  return model === 'mPOP';
}

const INTERFACE_LABELS: Record<PrinterInterface, string> = {
  lan: 'LAN',
  bluetooth: 'Bluetooth',
  bluetoothLE: 'Bluetooth LE',
  usb: 'USB',
};

/** Short label for an interface ("LAN", "Bluetooth", ...). */
export function getInterfaceLabel(interfaceType: PrinterInterface): string {
  return INTERFACE_LABELS[interfaceType];
}

/** Cash drawers the SDK can open without a printer (USB, Android only). */
const STANDALONE_DRAWER_MODELS: ReadonlySet<PrinterModelId> = new Set<PrinterModelId>(['CD5']);

/** True for devices that are a cash drawer rather than a printer (e.g. CD5 over USB). */
export function isStandaloneDrawerModel(model: PrinterModelId): boolean {
  return STANDALONE_DRAWER_MODELS.has(model);
}

/** True when a catalog cash drawer (e.g. "Max Series Cash Drawers - CD5") has a standalone SDK model. */
export function hasDirectDrawerSupport(catalogItem: string): boolean {
  return [...STANDALONE_DRAWER_MODELS].some(model => matchesCatalogItem(model, catalogItem));
}

/**
 * True when a catalog cash drawer can be connected and opened without a printer on `platform`.
 * The CD5 is both printer-driven and USB; StarXpand reaches it over USB on Android only, so on iOS
 * it is opened through a printer.
 */
export function supportsDirectDrawerConnection(catalogItem: string, platform: string): boolean {
  return platform === 'android' && hasDirectDrawerSupport(catalogItem);
}
