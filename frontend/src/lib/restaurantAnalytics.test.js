import { describe, expect, it } from 'vitest'
import { change, summarise } from './restaurantAnalytics'

const now = new Date(2026, 5, 15, 18, 0).getTime() // a Monday
const at = (daysAgo, hour = 13) => new Date(2026, 5, 15 - daysAgo, hour).toISOString()

const order = (daysAgo, status, subtotal, extra = {}) => ({
  status,
  subtotal,
  placed_at: at(daysAgo),
  order_items: [{ menu_item_id: 'a', item_name: 'Biryani', unit_price: subtotal, quantity: 1 }],
  ...extra,
})
const menu = [{ id: 'a', is_veg: false, menu_categories: { name: 'Mains' } }]

describe('summarise', () => {
  const orders = [
    order(0, 'DELIVERED', 300, { accepted_at: at(0, 14), ready_at: at(0, 15) }),
    order(2, 'DELIVERED', 100),
    order(1, 'RESTAURANT_REJECTED', 999),
    order(9, 'DELIVERED', 200), // previous week
  ]
  const data = summarise({ orders, menu, days: 7, now })

  it('counts sales from delivered orders in the period only', () => {
    expect(data.now).toEqual({ sales: 400, delivered: 2, orders: 3, average: 200 })
    expect(data.before.sales).toBe(200)
    expect(change(data.now.sales, data.before.sales)).toBe(100)
    expect(change(5, 0)).toBeNull()
  })

  it('has one trend point per day, ending today', () => {
    expect(data.trend).toHaveLength(7)
    expect(data.trend.at(-1).sales).toBe(300)
    expect(data.trend.reduce((s, d) => s + d.sales, 0)).toBe(400)
  })

  it('groups dishes, categories, diet, outcomes and busy times', () => {
    expect(data.topDishes).toEqual([{ label: 'Biryani', quantity: 2, value: 400 }])
    expect(data.categories).toEqual([{ label: 'Mains', value: 400 }])
    expect(data.diet).toEqual([{ label: 'Veg', value: 0 }, { label: 'Non-veg', value: 2 }])
    expect(data.outcomes.map((o) => o.value)).toEqual([2, 0, 1, 0])
    expect(data.heat[0][13]).toBe(1) // Monday 1pm
    expect(data.acceptMinutes).toBe(60)
    expect(data.prepMinutes).toBe(60)
  })

  it('switches to weekly points for long ranges and copes with no orders', () => {
    expect(summarise({ orders: [order(100, 'DELIVERED', 50)], days: null, now }).step).toBe(7)
    const empty = summarise({ orders: [], days: 30, now })
    expect(empty.now.sales).toBe(0)
    expect(empty.rating).toBeNull()
  })
})
