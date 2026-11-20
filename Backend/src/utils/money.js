function toPaisa(amount) {
  return Math.round(Number(amount || 0) * 100);
}

function fromPaisa(paisa) {
  return Math.round(Number(paisa || 0)) / 100;
}

function roundMoney(amount) {
  return fromPaisa(toPaisa(amount));
}

module.exports = { toPaisa, fromPaisa, roundMoney };
