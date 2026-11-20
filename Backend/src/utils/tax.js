/** Payment-based sales tax rates (authoritative) */
const TAX_BY_PAYMENT = {
  cash: 0.16,
  card: 0.08,
  mobile: 0.16,
  other: 0.16,
};

function taxRateForPayment(paymentMethod) {
  const key = String(paymentMethod || 'cash').toLowerCase();
  return TAX_BY_PAYMENT[key] ?? 0.16;
}

module.exports = { TAX_BY_PAYMENT, taxRateForPayment };
