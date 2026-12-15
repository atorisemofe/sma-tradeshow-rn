/**
 * Render smoke tests: every screen mounts with mocked hardware and navigation.
 * Hardware behaviour itself must be verified on real printers (see README "Hardware test checklist").
 */
import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TextInput } from 'react-native';
import { CatalogScreen } from '../src/screens/CatalogScreen';
import { DeviceStatusScreen } from '../src/screens/DeviceStatusScreen';
import { HomeScreen } from '../src/screens/HomeScreen';
import { PartNumbersScreen } from '../src/screens/PartNumbersScreen';
import { PrinterSearchScreen } from '../src/screens/PrinterSearchScreen';
import { ScaleOutputScreen } from '../src/screens/ScaleOutputScreen';
import { ScannerOutputScreen } from '../src/screens/ScannerOutputScreen';
import { ScannerPairScreen } from '../src/screens/ScannerPairScreen';
import { ScannerDeviceListItem } from '../src/components/ScannerDeviceListItem';
import { AppButton } from '../src/components/AppButton';
import { ScannerProvider } from '../src/providers/ScannerProvider';
import { ScannerService } from '../src/services/scanners/ScannerService';
import { ScaleSearchScreen } from '../src/screens/ScaleSearchScreen';
import { ProductInfoScreen } from '../src/screens/ProductInfoScreen';
import { SplashScreen } from '../src/screens/SplashScreen';
import { TradeShowAddProductScreen } from '../src/screens/TradeShowAddProductScreen';
import { TradeShowCategoryScreen } from '../src/screens/TradeShowCategoryScreen';
import { TradeShowMainScreen } from '../src/screens/TradeShowMainScreen';
import { StationEditorScreen } from '../src/screens/StationEditorScreen';
import { StationCard } from '../src/components/StationCard';
import { TradeShowRow } from '../src/components/TradeShowRow';
import { StationSlotPicker } from '../src/components/StationSlotPicker';
import { getProductById } from '../src/data/catalog';
import { useTradeShowStore } from '../src/store/tradeShowStore';
import { scaleConnections } from '../src/services/scales/ScaleConnectionManager';
import { PosShopScreen } from '../src/screens/PosShopScreen';
import { PosPayScreen } from '../src/screens/PosPayScreen';
import { PosSettingsScreen } from '../src/screens/PosSettingsScreen';
import { PosBarcodeSheetScreen } from '../src/screens/PosBarcodeSheetScreen';
import { usePosStore } from '../src/store/posStore';

jest.mock('react-native-device-info', () => ({
  __esModule: true,
  default: { getVersion: () => '1.0', getBuildNumber: () => '1', isEmulatorSync: () => true },
}));

// Screens render outside a navigator; focus is always on.
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View, SafeAreaProvider: View };
});

// Swipe actions render inline (left action, content, right action) so tests can press them.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const ReactActual = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  const methods = {
    close: () => undefined,
    openLeft: () => undefined,
    openRight: () => undefined,
    reset: () => undefined,
  };
  return {
    __esModule: true,
    default: ReactActual.forwardRef(
      (
        props: {
          children: unknown;
          renderLeftActions?: (...args: unknown[]) => unknown;
          renderRightActions?: (...args: unknown[]) => unknown;
        },
        _ref: unknown,
      ) =>
        ReactActual.createElement(
          View,
          null,
          props.renderLeftActions?.(0, 0, methods),
          props.children,
          props.renderRightActions?.(0, 0, methods),
        ),
    ),
  };
});

jest.mock('react-native-reorderable-list', () => {
  const { FlatList } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: FlatList,
    useReorderableDrag: () => () => undefined,
  };
});

jest.mock('../src/services/printer/PrinterService', () => ({
  printerService: {
    getSdkVersion: () => '1.14.0',
    discoverPrinters: jest.fn(async () => ({ ok: true, value: [] })),
    stopDiscovery: jest.fn(async () => undefined),
    getStatus: jest.fn(async () => ({ ok: false, error: { code: 'notFound', detail: 'mock' } })),
    connectPrinter: jest.fn(),
    print: jest.fn(),
    printDocument: jest.fn(),
    openDrawer: jest.fn(),
    openSession: jest.fn(async () => ({ ok: false, error: { code: 'notFound', detail: 'mock' } })),
    closeSession: jest.fn(async () => undefined),
  },
}));

function mockNavigation() {
  return {
    navigate: jest.fn(),
    goBack: jest.fn(),
    replace: jest.fn(),
    popTo: jest.fn(),
    reset: jest.fn(),
    setOptions: jest.fn(),
  };
}

interface ScreenTestProps {
  navigation: ReturnType<typeof mockNavigation>;
  route: { key: string; name: string; params: object | undefined };
}

/**
 * Screens are typed against React Navigation props; the test passes lightweight doubles instead.
 * `withScanner` wraps the screen in ScannerProvider (scan-to-field routing).
 */
async function render<P>(Screen: React.ComponentType<P>, params?: object, withScanner = false) {
  const TestScreen = Screen as unknown as React.ComponentType<ScreenTestProps>;
  const navigation = mockNavigation();
  const screen = <TestScreen navigation={navigation} route={{ key: 'k', name: 'n', params }} />;
  let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      withScanner ? <ScannerProvider>{screen}</ScannerProvider> : screen,
    );
  });
  return { renderer: renderer as ReactTestRenderer.ReactTestRenderer, navigation };
}

const MCP3 = getProductById('printers/mC-Print3');

/** All rendered text, joined – avoids serialising the (circular) fiber tree. */
function allText(renderer: ReactTestRenderer.ReactTestRenderer): string {
  const collect = (node: unknown): string =>
    typeof node === 'string' || typeof node === 'number'
      ? String(node)
      : Array.isArray(node)
      ? node.map(collect).join('')
      : '';
  return renderer.root
    .findAllByType(Text)
    .map(instance => collect(instance.props.children))
    .join('\n');
}

beforeAll(() => {
  jest.useFakeTimers();
  if (MCP3) {
    useTradeShowStore.getState().addProduct(MCP3);
    useTradeShowStore.getState().setHasHydrated(true);
  }
});

afterAll(() => {
  jest.useRealTimers();
});

describe('screen smoke tests', () => {
  it('Splash', async () => {
    const { renderer } = await render(SplashScreen);
    expect(renderer.toJSON()).toBeTruthy();
  });

  it('Home shows the three modes and versions', async () => {
    const { renderer, navigation } = await render(HomeScreen);
    const text = allText(renderer);
    expect(text).toContain('Product Catalog');
    expect(text).toContain('Tradeshow');
    expect(text).toContain('POS Shop');
    const pos = renderer.root
      .findAllByProps({ accessibilityLabel: 'POS Shop' })
      .find(node => typeof node.props.onPress === 'function');
    await ReactTestRenderer.act(async () => pos?.props.onPress());
    expect(navigation.navigate).toHaveBeenCalledWith('PosShop');
    expect(text).toContain('1.14.0');
  });

  it('Catalog lists printers', async () => {
    const { renderer, navigation } = await render(CatalogScreen);
    expect(allText(renderer)).toContain('Receipt Printers');
    expect(navigation.setOptions).toHaveBeenCalled();
  });

  it('Product Info and Part Numbers', async () => {
    const info = await render(ProductInfoScreen, { productId: 'printers/mC-Print3' });
    expect(allText(info.renderer)).toContain('Key Features');
    const parts = await render(PartNumbersScreen, { productId: 'printers/SM-T400' });
    expect(allText(parts.renderer)).toContain('Part Number');
  });

  it('Trade show screens', async () => {
    const main = await render(TradeShowMainScreen);
    expect(allText(main.renderer)).toContain('mC-Print3');
    const category = await render(TradeShowCategoryScreen);
    expect(allText(category.renderer)).toContain('Cash Drawers');
    const add = await render(TradeShowAddProductScreen, { category: 'printers' });
    expect(allText(add.renderer)).toContain('1 in list'); // mC-Print3 already added (can add more)
  });

  it('Printer search and device status', async () => {
    const search = await render(PrinterSearchScreen, { itemId: 'printers/mC-Print3' });
    expect(allText(search.renderer)).toContain('Devices');
    const status = await render(DeviceStatusScreen, { itemId: 'printers/mC-Print3' });
    expect(allText(status.renderer)).toContain('Device Status');
  });

  it('Scale search and Scale Output (mock scale)', async () => {
    const scaleProduct = getProductById('scales/mG-S1501 Precision POS Scale');
    expect(scaleProduct).toBeDefined();
    if (!scaleProduct) {
      return;
    }
    await ReactTestRenderer.act(async () => {
      useTradeShowStore.getState().addProduct(scaleProduct);
    });

    const search = await render(ScaleSearchScreen, { itemId: scaleProduct.id });
    await ReactTestRenderer.act(async () => {
      await jest.advanceTimersByTimeAsync(1_000);
    });
    const searchText = allText(search.renderer);
    expect(searchText).toContain('Scales');
    expect(searchText).toContain('MG-S1501 (mock)');

    await ReactTestRenderer.act(async () => {
      useTradeShowStore.getState().assignScale(scaleProduct.id, {
        id: 'MOCK-MGS-0001',
        name: 'MG-S1501 (mock)',
        interfaceType: 'bluetoothLE',
        scaleType: 'MGS',
      });
    });
    const output = await render(ScaleOutputScreen, { itemId: scaleProduct.id });
    await ReactTestRenderer.act(async () => {
      await jest.advanceTimersByTimeAsync(2_000);
    });
    const outputText = allText(output.renderer);
    expect(outputText).toContain('Connected');
    expect(outputText).toContain('kg');
    expect(outputText).toContain('Zero');
    await ReactTestRenderer.act(async () => {
      await ReactTestRenderer.act(async () => output.renderer.unmount());
      await ReactTestRenderer.act(async () => search.renderer.unmount());
    });
    // Closing Scale Output keeps the scale connected (held for the Trade Show session).
    expect(scaleConnections.getLink('MOCK-MGS-0001').status).toBe('connected');
    await ReactTestRenderer.act(async () => {
      await scaleConnections.disconnectAll();
    });
  });

  it('Scanner pairing (mock USB list) and Scanner Output scan log', async () => {
    const scannerProduct = getProductById(
      'scanners/BSH-20U Handheld Wired USB 1D/2D Barcode Scanner',
    );
    expect(scannerProduct).toBeDefined();
    if (!scannerProduct) {
      return;
    }
    await ReactTestRenderer.act(async () => {
      useTradeShowStore.getState().addProduct(scannerProduct);
    });

    const pair = await render(ScannerPairScreen, { itemId: scannerProduct.id }, true);
    await ReactTestRenderer.act(async () => {
      await jest.advanceTimersByTimeAsync(2_000);
    });
    expect(allText(pair.renderer)).toContain('BSH-20U (mock)');
    const [first] = pair.renderer.root.findAllByType(ScannerDeviceListItem);
    await ReactTestRenderer.act(async () => {
      first?.props.onPress(first.props.device);
      await jest.advanceTimersByTimeAsync(2_000);
    });
    expect(pair.navigation.replace).toHaveBeenCalledWith('ScannerOutput', {
      itemId: scannerProduct.id,
    });
    expect(
      useTradeShowStore.getState().items.find(i => i.id === scannerProduct.id)?.scanner?.id,
    ).toBe(first?.props.device.id);
    await ReactTestRenderer.act(async () => pair.renderer.unmount());

    const output = await render(ScannerOutputScreen, { itemId: scannerProduct.id }, true);
    expect(allText(output.renderer)).toContain('Connected');
    // No tapping needed: every scan goes into the box, one per line.
    await ReactTestRenderer.act(async () => {
      ScannerService.simulateScan('SN-0001');
      ScannerService.simulateScan('SN-0002');
      await jest.advanceTimersByTimeAsync(100);
    });
    const text = allText(output.renderer);
    expect(text).toContain('SN-0001\nSN-0002');
    expect(text).toContain('2 scans');
    await ReactTestRenderer.act(async () => {
      await ScannerService.disconnect();
      await ReactTestRenderer.act(async () => output.renderer.unmount());
    });
  });

  describe('iOS pairing steps (barcode mode)', () => {
    const scannerId = 'scanners/BSH-32B Wireless 1D/2D Bluetooth Barcode Scanner';
    const pairedScanner = {
      id: 'MOCK-SCANNER-BLE',
      name: 'BSH329903413',
      connectionType: 'BLE' as const,
    };

    beforeEach(() => {
      jest.spyOn(ScannerService, 'pairingMode', 'get').mockReturnValue('barcode');
      jest.spyOn(ScannerService, 'getPairingImage').mockResolvedValue({
        ok: false,
        error: { code: 'NOT_AVAILABLE', message: 'test', recoverable: false },
      });
      jest.spyOn(ScannerService, 'discover').mockResolvedValue({ ok: true, value: [] });
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('offers a scanner already paired with the iPad (no codes)', async () => {
      jest.spyOn(ScannerService, 'getPairedScanners').mockResolvedValue([pairedScanner]);
      const pair = await render(ScannerPairScreen, { itemId: scannerId }, true);
      const text = allText(pair.renderer);
      expect(text).toContain('Already paired with this iPad');
      expect(text).toContain('BSH329903413');
      expect(ScannerService.discover).not.toHaveBeenCalled(); // No pairing window yet.
      await ReactTestRenderer.act(async () => pair.renderer.unmount());
    });

    it('shows step 1 (BLE mode) then step 2 (pairing code) when nothing is paired', async () => {
      jest.spyOn(ScannerService, 'getPairedScanners').mockResolvedValue([]);
      const pair = await render(ScannerPairScreen, { itemId: scannerId }, true);
      expect(allText(pair.renderer)).toContain('Looking for scanners already paired');
      await ReactTestRenderer.act(async () => {
        await jest.advanceTimersByTimeAsync(3_000);
      });
      expect(allText(pair.renderer)).toContain('Step 1 of 2');
      expect(ScannerService.discover).not.toHaveBeenCalled();
      const next = pair.renderer.root
        .findAllByType(AppButton)
        .find(button => button.props.label === 'Next');
      await ReactTestRenderer.act(async () => {
        next?.props.onPress();
      });
      expect(allText(pair.renderer)).toContain('Step 2 of 2');
      expect(ScannerService.discover).toHaveBeenCalled();
      await ReactTestRenderer.act(async () => pair.renderer.unmount());
    });
  });

  it('Catalog search filters by typed text', async () => {
    const { renderer } = await render(CatalogScreen);
    const [search] = renderer.root.findAllByType(TextInput);
    await ReactTestRenderer.act(async () => {
      search?.props.onChangeText('cd5');
    });
    expect(allText(renderer)).toContain('CD5');
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('Trade show shows the scale row with Scale Output', async () => {
    const main = await render(TradeShowMainScreen);
    expect(allText(main.renderer)).toContain('Scale Output');
  });

  it('Trade show shows an mC-Connect Drawer row (Connect, no Test Print)', async () => {
    const product = getProductById('cashdrawers/mC-Connect Drawer');
    let id = '';
    await ReactTestRenderer.act(async () => {
      if (product) {
        id = useTradeShowStore.getState().addProduct(product);
      }
    });
    const main = await render(TradeShowMainScreen);
    const row = main.renderer.root
      .findAllByType(TradeShowRow)
      .find(node => node.props.item.id === id);
    expect(row?.props.presentation).toMatchObject({
      typeLabel: 'Cash Drawer Controller',
      connectionLabel: 'Not paired',
      showPrintButton: false,
    });
    await ReactTestRenderer.act(async () => {
      await ReactTestRenderer.act(async () => main.renderer.unmount());
      useTradeShowStore.getState().removeItem(id);
    });
  });

  it('Trade show rows swipe to Delete (no Edit button in the header)', async () => {
    const main = await render(TradeShowMainScreen);
    const text = allText(main.renderer);
    expect(text).toContain('Delete');
    const headerRight = main.navigation.setOptions.mock.calls.at(-1)?.[0]?.headerRight;
    let header: ReactTestRenderer.ReactTestRenderer | undefined;
    await ReactTestRenderer.act(async () => {
      header = ReactTestRenderer.create(headerRight());
    });
    const labels = header?.root.findAllByType(Text).map(node => node.props.children) ?? [];
    expect(labels).toContain('Clear');
    expect(labels).not.toContain('Edit');
    await ReactTestRenderer.act(async () => header?.unmount());
  });

  it('Stations: editor, card in the Trade Show list, Scanner Output via printer', async () => {
    const drawer = getProductById('cashdrawers/Value Series Cash Drawer - CD3');
    const scannerProduct = getProductById('scanners/BSD-40U Desktop 1D/2D Barcode Scanner');
    await ReactTestRenderer.act(async () => {
      if (drawer && scannerProduct) {
        useTradeShowStore.getState().addProduct(drawer);
        useTradeShowStore.getState().addProduct(scannerProduct);
      }
    });

    const editor = await render(StationEditorScreen, {});
    const editorText = allText(editor.renderer);
    expect(editorText).toContain('PRINTER');
    expect(editorText).toContain('Choose a printer first'); // Drawer slot waits for the printer.
    // One step: pick a printer straight from the catalog; the slot fills and the drawer slot opens.
    const picker = editor.renderer.root.findByType(StationSlotPicker);
    const tsp = getProductById('printers/TSP143IV');
    await ReactTestRenderer.act(async () => {
      editor.renderer.root
        .findAllByType(AppButton)
        .find(button => button.props.label === 'Choose…')
        ?.props.onPress();
    });
    expect(
      editor.renderer.root.findByType(StationSlotPicker).props.products.length,
    ).toBeGreaterThan(5);
    await ReactTestRenderer.act(async () => {
      if (tsp) {
        picker.props.onPickProduct(tsp);
      }
    });
    const pickedText = allText(editor.renderer);
    expect(pickedText).toContain('TSP143IV');
    expect(pickedText).not.toContain('Choose a printer first');
    // Two optional drawer slots, labelled by channel.
    expect(pickedText).toContain('CASH DRAWER · CHANNEL 1');
    expect(pickedText).toContain('CASH DRAWER · CHANNEL 2');
    await ReactTestRenderer.act(async () => {
      editor.renderer.root
        .findAllByType(AppButton)
        .filter(button => button.props.label === 'Choose…')[1]
        ?.props.onPress();
    });
    expect(editor.renderer.root.findByType(StationSlotPicker).props.title).toBe(
      'Choose the cash drawer (channel 2)',
    );
    await ReactTestRenderer.act(async () => {
      if (drawer) {
        editor.renderer.root.findByType(StationSlotPicker).props.onPickProduct(drawer);
      }
    });
    expect(allText(editor.renderer)).toContain('Opens with drawer channel 2');
    await ReactTestRenderer.act(async () => editor.renderer.unmount());

    await ReactTestRenderer.act(async () => {
      useTradeShowStore.getState().saveStation({
        id: 'station-smoke',
        name: 'Front counter',
        printerItemId: 'printers/mC-Print3',
        drawerItemId: 'cashdrawers/Value Series Cash Drawer - CD3',
        drawer2ItemId: null,
        scannerItemId: 'scanners/BSD-40U Desktop 1D/2D Barcode Scanner',
        scannerMode: 'printer',
        autoConnect: false,
      });
    });
    const main = await render(TradeShowMainScreen);
    expect(main.renderer.root.findAllByType(StationCard)).toHaveLength(1);
    const text = allText(main.renderer);
    expect(text).toContain('Front counter');
    expect(text).toContain('Open Drawer');
    expect(text).toContain('Via printer');

    const edit = await render(StationEditorScreen, { stationId: 'station-smoke' });
    const editText = allText(edit.renderer);
    expect(editText).toContain('Value Series Cash Drawer - CD3');
    expect(editText).toContain('Delete Station');
    await ReactTestRenderer.act(async () => edit.renderer.unmount());

    const output = await render(ScannerOutputScreen, {
      itemId: 'scanners/BSD-40U Desktop 1D/2D Barcode Scanner',
    });
    expect(allText(output.renderer)).toContain('Via mC-Print3');
    await ReactTestRenderer.act(async () => {
      await ReactTestRenderer.act(async () => output.renderer.unmount());
      await ReactTestRenderer.act(async () => main.renderer.unmount());
      useTradeShowStore.getState().deleteStation('station-smoke');
    });
  });

  describe('POS Shop', () => {
    beforeEach(async () => {
      await ReactTestRenderer.act(async () => {
        usePosStore.setState({ cart: [], lastSale: null, nextTransaction: 1001 });
        usePosStore.getState().setHasHydrated(true);
      });
    });

    it('lists products by category and adds them to the cart', async () => {
      const { renderer, navigation } = await render(PosShopScreen, undefined, true);
      let text = allText(renderer);
      expect(text).toContain('Food & Snacks');
      expect(text).toContain('Coffee & Drinks');
      expect(text).toContain('Latte');
      expect(text).not.toContain('No receipt printer'); // Station status lives in POS Settings.
      expect(text).toContain('Scan a barcode or tap a product to start a sale.');
      expect(navigation.setOptions).toHaveBeenCalled();

      await ReactTestRenderer.act(async () => {
        usePosStore.getState().addProduct('drink-latte');
        usePosStore.getState().addProduct('drink-latte');
      });
      text = allText(renderer);
      expect(text).toContain('$11.73'); // 11.00 + 6.625% tax
      await ReactTestRenderer.act(async () => renderer.unmount());
    });

    it('checks out with cash and card', async () => {
      await ReactTestRenderer.act(async () => usePosStore.getState().addProduct('drink-latte'));
      const { renderer } = await render(PosPayScreen);
      const text = allText(renderer);
      expect(text).toContain('$5.86');
      expect(text).toContain('Cash');
      expect(text).toContain('Credit');
      await ReactTestRenderer.act(async () => renderer.unmount());
    });

    it('sets up the station and shows the barcode sheet', async () => {
      const settings = await render(PosSettingsScreen);
      const text = allText(settings.renderer);
      expect(text).toContain('SHOP');
      expect(text).toContain('Choose Printer');
      const taxValues = settings.renderer.root
        .findAllByType(TextInput)
        .map(input => input.props.value);
      expect(taxValues).toContain('6.625');
      await ReactTestRenderer.act(async () => settings.renderer.unmount());
      const sheet = await render(PosBarcodeSheetScreen);
      const sheetText = allText(sheet.renderer);
      expect(sheetText).toContain('Coffee & Drinks'); // Later sections are windowed by the SectionList.
      expect(sheetText).toContain('2000000000015');
      await ReactTestRenderer.act(async () => sheet.renderer.unmount());
    });
  });
});
