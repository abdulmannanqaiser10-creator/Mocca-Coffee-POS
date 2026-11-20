/** PKR money helpers — integer paisa math avoids float drift */

export const CURRENCY_CODE = 'PKR';
export const CURRENCY_SYMBOL = 'Rs.';

export function toPaisa(amount) {
  return Math.round(Number(amount || 0) * 100);
}

export function fromPaisa(paisa) {
  return Math.round(Number(paisa || 0)) / 100;
}

export function roundMoney(amount) {
  return fromPaisa(toPaisa(amount));
}

/**
 * Format as Pakistani Rupees: Rs. 1,250.00
 */
export function formatPKR(amount, { withDecimals = true, symbol = CURRENCY_SYMBOL } = {}) {
  const n = roundMoney(amount);
  const formatted = n.toLocaleString('en-PK', {
    minimumFractionDigits: withDecimals ? 2 : 0,
    maximumFractionDigits: withDecimals ? 2 : 0,
  });
  return `${symbol} ${formatted}`;
}

export function moneyParts(subtotal, discountAmount = 0, discountPercent = 0, taxRate = 0) {
  const sub = toPaisa(subtotal);
  let discount = toPaisa(discountAmount);
  if (Number(discountPercent) > 0) {
    discount += Math.round((sub * Number(discountPercent)) / 100);
  }
  if (discount > sub) discount = sub;
  const taxable = sub - discount;
  const tax = Math.round(taxable * Number(taxRate || 0));
  const total = taxable + tax;
  return {
    subtotal: fromPaisa(sub),
    discount: fromPaisa(discount),
    tax: fromPaisa(tax),
    total: fromPaisa(total),
  };
}
