import { Image } from 'react-native';
import { StarXpandCommand } from 'react-native-star-io10';
import type { DrawerChannel } from '../../../types/printer';
import { encodeMonoPng, toBase64 } from './raster/png';
import { rasterizeCode128 } from './raster/barcodeRasterizer';
import { rasterizeTextBlocks } from './raster/textRasterizer';
import type { ReceiptAlignment, ReceiptBlock, ReceiptDocument, TextBlock } from './receiptModel';

const logoAsset: number = require('../../../assets/print/star-logo-black.png');

/**
 * Image source for the receipt logo.
 * Phase 1 note A1, approach 1: a Metro-managed asset URI. The SDK resolves URIs first on both platforms
 * (http:// in development, bundled file/resource in release builds).
 */
function getLogoSource(): string {
  const resolved = Image.resolveAssetSource(logoAsset);
  if (!resolved) {
    throw new Error('Receipt logo asset could not be resolved.');
  }
  return resolved.uri;
}

const ALIGNMENT: Record<ReceiptAlignment, StarXpandCommand.Printer.Alignment> = {
  left: StarXpandCommand.Printer.Alignment.Left,
  center: StarXpandCommand.Printer.Alignment.Center,
  right: StarXpandCommand.Printer.Alignment.Right,
};

function hasStyle(block: TextBlock): boolean {
  return Boolean(
    block.align || block.bold || block.invert || block.underline || block.magnification,
  );
}

/** Appends one text block, scoping its styles with a nested PrinterBuilder. */
function appendText(printer: StarXpandCommand.PrinterBuilder, block: TextBlock): void {
  if (!hasStyle(block)) {
    printer.actionPrintText(block.text);
    return;
  }
  const styled = new StarXpandCommand.PrinterBuilder();
  if (block.align) {
    styled.styleAlignment(ALIGNMENT[block.align]);
  }
  if (block.bold) {
    styled.styleBold(true);
  }
  if (block.invert) {
    styled.styleInvert(true);
  }
  if (block.underline) {
    styled.styleUnderLine(true);
  }
  if (block.magnification) {
    styled.styleMagnification(
      new StarXpandCommand.MagnificationParameter(
        block.magnification.width,
        block.magnification.height,
      ),
    );
  }
  styled.actionPrintText(block.text);
  printer.add(styled);
}

function appendBlock(printer: StarXpandCommand.PrinterBuilder, block: ReceiptBlock): void {
  switch (block.type) {
    case 'text':
      appendText(printer, block);
      return;
    case 'logo':
      printer.add(
        new StarXpandCommand.PrinterBuilder()
          .styleAlignment(StarXpandCommand.Printer.Alignment.Center)
          .actionPrintImage(
            new StarXpandCommand.Printer.ImageParameter(
              getLogoSource(),
              block.widthDots,
            ).setEffectDiffusion(true),
          ),
      );
      return;
    case 'barcode':
      printer.add(
        new StarXpandCommand.PrinterBuilder()
          .styleAlignment(StarXpandCommand.Printer.Alignment.Center)
          .actionPrintBarcode(
            new StarXpandCommand.Printer.BarcodeParameter(
              block.content,
              StarXpandCommand.Printer.BarcodeSymbology.Code128,
            )
              .setBarDots(block.barDots)
              .setHeight(5)
              .setPrintHri(true),
          ),
      );
      return;
    case 'qrCode':
      printer.add(
        new StarXpandCommand.PrinterBuilder()
          .styleAlignment(StarXpandCommand.Printer.Alignment.Center)
          .actionPrintQRCode(
            new StarXpandCommand.Printer.QRCodeParameter(block.content)
              .setModel(StarXpandCommand.Printer.QRCodeModel.Model2)
              .setLevel(StarXpandCommand.Printer.QRCodeLevel.M)
              .setCellSize(5),
          ),
      );
      return;
    case 'feed':
      printer.actionFeedLine(block.lines);
      return;
  }
}

const DRAWER_CHANNEL: Record<DrawerChannel, StarXpandCommand.Drawer.Channel> = {
  1: StarXpandCommand.Drawer.Channel.No1,
  2: StarXpandCommand.Drawer.Channel.No2,
  3: StarXpandCommand.Drawer.Channel.No3,
  4: StarXpandCommand.Drawer.Channel.No4,
};

function drawerParameter(channel: DrawerChannel): StarXpandCommand.Drawer.OpenParameter {
  return new StarXpandCommand.Drawer.OpenParameter().setChannel(DRAWER_CHANNEL[channel]);
}

/** How a document should be rendered for the connected printer. */
export interface RenderOptions {
  /**
   * Render text as images. Required for graphic-only printers (TSP100III series, StarGraphic
   * emulation) which cannot print text commands.
   */
  textAsImage: boolean;
  /** Printable width in dots (image width when `textAsImage` is on). */
  printableDots: number;
  /**
   * Include barcode / QR blocks as printer commands. Off for graphic-only printers, which can't print
   * code commands: there barcodes are drawn as images (when `textAsImage`) and QR codes are skipped.
   */
  includeCodes: boolean;
}

/** Appends a run of text blocks as one rasterized image (graphic-only printers). */
function appendTextAsImage(
  printer: StarXpandCommand.PrinterBuilder,
  blocks: readonly TextBlock[],
  widthDots: number,
): void {
  const bitmap = rasterizeTextBlocks(blocks, widthDots);
  printer.actionPrintImage(
    new StarXpandCommand.Printer.ImageParameter(toBase64(encodeMonoPng(bitmap)), bitmap.width),
  );
}

/**
 * Converts a ReceiptDocument into a StarXpand command string for `StarPrinter.print()`.
 * The emulation (StarPRNT / StarGraphic / ...) is chosen by the SDK from the connected printer;
 * for graphic-only printers text is rasterized here first (`options.textAsImage`).
 */
export async function buildReceiptCommands(
  document: ReceiptDocument,
  options: RenderOptions,
): Promise<string> {
  const printer = new StarXpandCommand.PrinterBuilder()
    .styleInternationalCharacter(StarXpandCommand.Printer.InternationalCharacterType.Usa)
    .styleCharacterSpace(0);

  let pendingText: TextBlock[] = [];
  const flushText = (): void => {
    if (pendingText.length > 0) {
      appendTextAsImage(printer, pendingText, options.printableDots);
      pendingText = [];
    }
  };

  for (const block of document.blocks) {
    if (block.type === 'barcode' && !options.includeCodes && options.textAsImage) {
      // Graphic-only printers can't print barcode commands: draw the Code 128 as an image (v2.5).
      flushText();
      const bitmap = rasterizeCode128(block.content, block.barDots, options.printableDots);
      printer.actionPrintImage(
        new StarXpandCommand.Printer.ImageParameter(toBase64(encodeMonoPng(bitmap)), bitmap.width),
      );
      continue;
    }
    if ((block.type === 'barcode' || block.type === 'qrCode') && !options.includeCodes) {
      continue;
    }
    if (options.textAsImage && block.type === 'text') {
      pendingText.push(block);
      continue;
    }
    flushText();
    appendBlock(printer, block);
  }
  flushText();

  printer.actionCut(
    document.cut === 'full'
      ? StarXpandCommand.Printer.CutType.Full
      : StarXpandCommand.Printer.CutType.Partial,
  );

  const documentBuilder = new StarXpandCommand.DocumentBuilder();
  if (document.printableAreaMm !== undefined) {
    documentBuilder.settingPrintableArea(document.printableAreaMm);
  }
  documentBuilder.addPrinter(printer);
  if (document.openDrawer) {
    documentBuilder.addDrawer(new StarXpandCommand.DrawerBuilder().actionOpen(drawerParameter(1)));
  }

  return new StarXpandCommand.StarXpandCommandBuilder().addDocument(documentBuilder).getCommands();
}

/** Command that opens the cash drawer / triggers the external device on `channel`. */
export async function buildDrawerCommands(channel: DrawerChannel): Promise<string> {
  const documentBuilder = new StarXpandCommand.DocumentBuilder().addDrawer(
    new StarXpandCommand.DrawerBuilder().actionOpen(drawerParameter(channel)),
  );
  return new StarXpandCommand.StarXpandCommandBuilder().addDocument(documentBuilder).getCommands();
}
