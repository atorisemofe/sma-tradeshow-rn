/**
 * Render smoke tests: every screen mounts with mocked hardware and navigation.
 * Hardware behaviour itself must be verified on real printers (see README "Hardware test checklist").
 */
import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import { CatalogScreen } from '../src/screens/CatalogScreen';
import { DeviceStatusScreen } from '../src/screens/DeviceStatusScreen';
import { HomeScreen } from '../src/screens/HomeScreen';
import { PartNumbersScreen } from '../src/screens/PartNumbersScreen';
import { PrinterSearchScreen } from '../src/screens/PrinterSearchScreen';
import { ScaleOutputScreen } from '../src/screens/ScaleOutputScreen';
import { ScaleSearchScreen } from '../src/screens/ScaleSearchScreen';
import { ProductInfoScreen } from '../src/screens/ProductInfoScreen';
import { SplashScreen } from '../src/screens/SplashScreen';
import { TradeShowAddProductScreen } from '../src/screens/TradeShowAddProductScreen';
import { TradeShowCategoryScreen } from '../src/screens/TradeShowCategoryScreen';
import { TradeShowMainScreen } from '../src/screens/TradeShowMainScreen';
import { getProductById } from '../src/data/catalog';
import { useTradeShowStore } from '../src/store/tradeShowStore';
import { scaleConnections } from '../src/services/scales/ScaleConnectionManager';

jest.mock('react-native-device-info', () => ({
  __esModule: true,
  default: { getVersion: () => '1.0', getBuildNumber: () => '1' },
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View, SafeAreaProvider: View };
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
    openDrawer: jest.fn(),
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

/** Screens are typed against React Navigation props; the test passes lightweight doubles instead. */
async function render<P>(Screen: React.ComponentType<P>, params?: object) {
  const TestScreen = Screen as unknown as React.ComponentType<ScreenTestProps>;
  const navigation = mockNavigation();
  let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <TestScreen navigation={navigation} route={{ key: 'k', name: 'n', params }} />,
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

  it('Home shows both entry points and versions', async () => {
    const { renderer } = await render(HomeScreen);
    const text = allText(renderer);
    expect(text).toContain('Product Catalog');
    expect(text).toContain('Tradeshow');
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
    expect(allText(add.renderer)).toContain('Remove'); // mC-Print3 already added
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
      output.renderer.unmount();
      search.renderer.unmount();
    });
    // Closing Scale Output keeps the scale connected (held for the Trade Show session).
    expect(scaleConnections.getLink('MOCK-MGS-0001').status).toBe('connected');
    await ReactTestRenderer.act(async () => {
      await scaleConnections.disconnectAll();
    });
  });

  it('Trade show shows the scale row with Scale Output', async () => {
    const main = await render(TradeShowMainScreen);
    expect(allText(main.renderer)).toContain('Scale Output');
  });
});
