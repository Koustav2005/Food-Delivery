// Checkout money math, kept pure so it can be unit-tested.

export const TIP_PRESETS = [0, 10, 20, 30]
export const MAX_TIP = 1000

const round2 = (n) => Math.round(n * 100) / 100

// Turns whatever the customer typed into a safe tip amount:
// blank / negative / non-numeric -> 0, capped at MAX_TIP, 2 decimals.
export function parseTip(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) return 0
  return round2(Math.min(n, MAX_TIP))
}

// Tax applies to the food subtotal only — a tip is a gift to the driver,
// not a taxable sale.
export function computeTotals({ subtotal, deliveryFee, taxRate, tip = 0 }) {
  const safeTip = parseTip(tip)
  const tax = round2(subtotal * taxRate)
  const total = round2(subtotal + deliveryFee + tax + safeTip)
  return { subtotal: round2(subtotal), deliveryFee, tax, tip: safeTip, total }
}
