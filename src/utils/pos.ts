import type { CartLine, PosProduct, SaleLine, Totals } from '../types/pos';

/**
 * POS Shop maths (v2.5). Pure functions over integer cents, so totals never pick up floating-point
 * drift; unit-tested in __tests__/pos.test.ts.
 */

/** EAN-13 check digit for the first 12 digits. */
export function ean13CheckDigit(first12: string): string {
  const total = first12
    .split('')
    .reduce((sum, digit, index) => sum + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return String((10 - (total % 10)) % 10);
}

/**
 * In-store EAN-13 for demo product number `n`: prefix 200 (GS1 range reserved for in-store use, so it
 * never clashes with a real retail barcode), the number padded to 9 digits, then the check digit.
 */
export function demoBarcode(n: number): string {
  const first12 = `200${String(n).padStart(9, '0')}`;
  return `${first12}${ean13CheckDigit(first12)}`;
}

/** True when `code` is a well-formed EAN-13 (13 digits, valid check digit). */
export function isValidEan13(code: string): boolean {
  return /^\d{13}$/.test(code) && ean13CheckDigit(code.slice(0, 12)) === code[12];
}

/**
 * Finds the product for a scan. Accepts the EAN-13 itself, or the same number as UPC-A / with
 * scanner noise (spaces, a leading AIM `]E0` identifier).
 */
export function findProductByBarcode(
  products: readonly PosProduct[],
  scan: string,
): PosProduct | undefined {
  const digits = scan.replace(/^\][A-Za-z]\d/, '').replace(/\D/g, '');
  if (!digits) {
    return undefined;
  }
  const padded = digits.padStart(13, '0');
  return products.find(product => product.barcode === digits || product.barcode === padded);
}

/** Adds one of `productId` (a repeated item increases its quantity, like scanning it again). */
export function addToCart(cart: readonly CartLine[], productId: string, quantity = 1): CartLine[] {
  const existing = cart.find(line => line.productId === productId);
  if (existing) {
    return cart.map(line =>
      line.productId === productId ? { ...line, quantity: line.quantity + quantity } : line,
    );
  }
  return [...cart, { productId, quantity }];
}

/** Sets a line's quantity; 0 or less removes the line. */
export function setCartQuantity(
  cart: readonly CartLine[],
  productId: string,
  quantity: number,
): CartLine[] {
  if (quantity <= 0) {
    return cart.filter(line => line.productId !== productId);
  }
  return cart.map(line => (line.productId === productId ? { ...line, quantity } : line));
}

/** Cart lines with names and prices; lines whose product no longer exists are dropped. */
export function saleLines(cart: readonly CartLine[], products: readonly PosProduct[]): SaleLine[] {
  const byId = new Map(products.map(product => [product.id, product]));
  return cart.flatMap(line => {
    const product = byId.get(line.productId);
    return product
      ? [
          {
            productId: product.id,
            name: product.name,
            barcode: product.barcode,
            quantity: line.quantity,
            unitCents: product.priceCents,
            totalCents: product.priceCents * line.quantity,
          },
        ]
      : [];
  });
}

/** Subtotal, tax (rounded half-up to the cent on the subtotal) and total. */
export function computeTotals(lines: readonly SaleLine[], taxRatePercent: number): Totals {
  const subtotalCents = lines.reduce((sum, line) => sum + line.totalCents, 0);
  const taxCents = Math.round((subtotalCents * taxRatePercent) / 100);
  return {
    subtotalCents,
    taxCents,
    totalCents: subtotalCents + taxCents,
    itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
  };
}

/**
 * Quick cash-tender buttons for a total, like a real POS: exact amount, the next whole dollar, then
 * the next $5 / $10 / $20 / $50 / $100 above it (no duplicates, at most `max`).
 */
export function quickTenders(totalCents: number, max = 6): number[] {
  const roundUp = (step: number): number => Math.ceil(totalCents / step) * step;
  const candidates = [totalCents, roundUp(100), roundUp(500), roundUp(1000), roundUp(2000)];
  for (const bill of [5000, 10000]) {
    candidates.push(bill >= totalCents ? bill : roundUp(bill));
  }
  const unique = [...new Set(candidates.filter(value => value >= totalCents && value > 0))];
  return unique.sort((a, b) => a - b).slice(0, max);
}

/** Change due for cash, or `null` when the amount tendered doesn't cover the total. */
export function changeDue(totalCents: number, tenderedCents: number): number | null {
  return tenderedCents >= totalCents ? tenderedCents - totalCents : null;
}

/** "12.34" → 1234; invalid or negative input → null. Accepts "12", "12.3", "$12.34", "1,234.50". */
export function parseMoney(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) {
    return null;
  }
  return Math.round(Number(cleaned) * 100);
}

/** 1234 → "12.34" (no currency symbol, like the receipts). */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** 1234 → "$12.34". */
export function formatMoney(cents: number, symbol: string): string {
  return cents < 0 ? `-${symbol}${formatCents(-cents)}` : `${symbol}${formatCents(cents)}`;
}

/** Transaction number for counter `n`: "T001001". */
export function transactionId(n: number): string {
  return `T${String(n).padStart(6, '0')}`;
}

/** Fake card authorisation for the simulated terminal (`random` is injectable for tests). */
export function fakeCardApproval(random: () => number = Math.random): {
  brand: string;
  last4: string;
  approvalCode: string;
} {
  const brands = ['Visa', 'Mastercard', 'Amex', 'Discover'];
  const pick = (count: number): number => Math.min(count - 1, Math.floor(random() * count));
  const digits = (count: number): string =>
    Array.from({ length: count }, () => String(pick(10))).join('');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
  const approvalCode = Array.from({ length: 6 }, () => alphabet[pick(alphabet.length)]).join('');
  return { brand: brands[pick(brands.length)] ?? 'Visa', last4: digits(4), approvalCode };
}

/** Two-letter initials for a placeholder product tile ("Bottled Water" → "BW"). */
export function productInitials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words.slice(0, 2).map(word => word[0]) : [name.slice(0, 2)];
  return letters.join('').toUpperCase();
}
