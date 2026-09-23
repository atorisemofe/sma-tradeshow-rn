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

  it('adds each product once and toggles it off', () => {
    const store = useTradeShowStore.getState();
    store.addProduct(MCP3);
    store.addProduct(MCP3);
    expect(useTradeShowStore.getState().items).toHaveLength(1);
    store.toggleProduct(MCP3);
    expect(useTradeShowStore.getState().items).toHaveLength(0);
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
});
