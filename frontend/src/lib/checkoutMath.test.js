import { describe, expect, it } from 'vitest'
import { MAX_TIP, computeTotals, parseTip } from './checkoutMath'

describe('parseTip', () => {
  it('passes valid amounts through', () => {
    expect(parseTip(20)).toBe(20)
    expect(parseTip('15.5')).toBe(15.5)
  })

  it('treats blank, negative and garbage as zero', () => {
    expect(parseTip('')).toBe(0)
    expect(parseTip(-5)).toBe(0)
    expect(parseTip('abc')).toBe(0)
    expect(parseTip(undefined)).toBe(0)
    expect(parseTip(NaN)).toBe(0)
  })

  it('caps at the maximum and rounds to 2 decimals', () => {
    expect(parseTip(99999)).toBe(MAX_TIP)
    expect(parseTip(10.456)).toBe(10.46)
  })
})

describe('computeTotals', () => {
  it('adds fee, tax and tip to the subtotal', () => {
    expect(computeTotals({ subtotal: 200, deliveryFee: 30, taxRate: 0.05, tip: 20 })).toEqual({
      subtotal: 200,
      deliveryFee: 30,
      tax: 10,
      tip: 20,
      total: 260,
    })
  })

  it('does not tax the tip', () => {
    const withTip = computeTotals({ subtotal: 100, deliveryFee: 30, taxRate: 0.05, tip: 50 })
    const noTip = computeTotals({ subtotal: 100, deliveryFee: 30, taxRate: 0.05 })
    expect(withTip.tax).toBe(noTip.tax)
    expect(withTip.total - noTip.total).toBe(50)
  })

  it('sanitises a bad tip instead of corrupting the total', () => {
    const t = computeTotals({ subtotal: 100, deliveryFee: 30, taxRate: 0.05, tip: -40 })
    expect(t.tip).toBe(0)
    expect(t.total).toBe(135)
  })
})
