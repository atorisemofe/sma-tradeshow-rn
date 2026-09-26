import { getProductById } from '../src/data/catalog';
import { useTradeShowStore } from '../src/store/tradeShowStore';
import type { CatalogEntry } from '../src/types/catalog';

function product(id: string): CatalogEntry {
  const entry = getProductById(id);
  if (!entry) {
    throw new Error(`Missing test product ${id}`);
  }
  return entry;
}

const MCP3 = product('printers/mC-Print3');
const MPOP = product('printers/mPOP®');
const SCALE = product('scales/mG-S322 Precision POS Scale');

describe('tradeShowStore', () => {
  beforeEach(() => useTradeShowStore.getState().clearAll());

  it('adds a product several times, each row with its own id (v2.2)', () => {
    const store = useTradeShowStore.getState();
    const first = store.addProduct(MCP3);
    const second = store.addProduct(MCP3);
    expect(first).toBe(MCP3.id); // The first copy keeps the product id (older saved lists).
    expect(second).toBe(`${MCP3.id}#2`);
    expect(useTradeShowStore.getState().items.map(item => item.productId)).toEqual([
      MCP3.id,
      MCP3.id,
    ]);
    store.removeItem(first);
    expect(store.addProduct(MCP3)).toBe(MCP3.id); // A freed id is reused.
    expect(useTradeShowStore.getState().items).toHaveLength(2);
  });

  it('reorders with drag (moveItem) and edit mode (up/down)', () => {
    const store = useTradeShowStore.getState();
    store.addProduct(MCP3);
    store.addProduct(MPOP);
    store.addProduct(SCALE);
    store.moveItem(0, 2);
    expect(useTradeShowStore.getState().items.map(i => i.name)).toEqual([
      MPOP.item,
      SCALE.item,
      MCP3.item,
    ]);
    store.moveItemUp(MCP3.id);
    expect(useTradeShowStore.getState().items[1]?.name).toBe(MCP3.item);
    store.moveItemDown(MPOP.id);
    expect(useTradeShowStore.getState().items.map(i => i.name)).toEqual([
      MCP3.item,
      MPOP.item,
      SCALE.item,
    ]);
    store.moveItemUp(MCP3.id); // already first: no-op
    expect(useTradeShowStore.getState().items[0]?.name).toBe(MCP3.item);
  });

  it('assigns and clears a printer; removing an item drops its connection', () => {
    const store = useTradeShowStore.getState();
    store.addProduct(MCP3);
    store.assignPrinter(MCP3.id, {
      interfaceType: 'bluetooth',
      identifier: 'mC-Print3-001',
      model: 'mC_Print3',
      macAddress: null,
      ipAddress: null,
    });
    expect(useTradeShowStore.getState().items[0]?.printer?.identifier).toBe('mC-Print3-001');
    store.disconnectPrinter(MCP3.id);
    expect(useTradeShowStore.getState().items[0]?.printer).toBeNull();
    store.removeItem(MCP3.id);
    expect(useTradeShowStore.getState().items).toHaveLength(0);
  });

  it('pairs and forgets a scale (v2)', () => {
    const scaleProduct = getProductById('scales/mG-S1501 Precision POS Scale');
    expect(scaleProduct).toBeDefined();
    if (!scaleProduct) {
      return;
    }
    const store = useTradeShowStore.getState();
    store.addProduct(scaleProduct);
    const scale = {
      id: 'S1',
      name: 'MG-S1501',
      interfaceType: 'bluetoothLE' as const,
      scaleType: 'MGS' as const,
    };
    useTradeShowStore.getState().assignScale(scaleProduct.id, scale);
    expect(
      useTradeShowStore.getState().items.find(item => item.id === scaleProduct.id)?.scale,
    ).toEqual(scale);
    expect(
      useTradeShowStore.getState().items.find(item => item.id === scaleProduct.id)
        ?.scaleAutoConnect,
    ).toBe(true);
    useTradeShowStore.getState().setScaleAutoConnect(scaleProduct.id, false);
    const disconnected = useTradeShowStore
      .getState()
      .items.find(item => item.id === scaleProduct.id);
    expect(disconnected?.scale).toEqual(scale); // Disconnect keeps the pairing.
    expect(disconnected?.scaleAutoConnect).toBe(false);
    useTradeShowStore.getState().forgetScale(scaleProduct.id);
    expect(
      useTradeShowStore.getState().items.find(item => item.id === scaleProduct.id)?.scale,
    ).toBeNull();
  });

  it('upgrades v1 persisted items (no scale field) to scale: null', () => {
    const merge = useTradeShowStore.persist.getOptions().merge;
    expect(merge).toBeDefined();
    const legacyItem = {
      id: 'printers/mC-Print3',
      productId: 'printers/mC-Print3',
      category: 'printers',
      kind: 'printer',
      name: 'mC-Print3',
      type: 'Thermal',
      image: 'mc-print3-1-blk',
      printer: null,
    };
    const merged = merge?.({ items: [legacyItem] }, useTradeShowStore.getState());
    expect(merged?.items[0]?.scale).toBeNull();
    expect(merged?.items[0]?.scaleAutoConnect).toBe(false);
  });
});
