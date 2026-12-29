import { describe, expect, it } from 'vitest'
import { mealLines } from './mealCart'

const item = (id, extra) => ({ id, name: id, price: 100, is_veg: true, is_available: true, ...extra })
const pick = (id, quantity) => ({ id, name: id, quantity })

describe('mealLines', () => {
  it('keeps the quantities and takes the first available required option', () => {
    const groups = [{
      id: 'g', name: 'Size', menu_item_id: 'naan', min_select: 1, max_select: 1,
      menu_options: [
        { id: 'b', name: 'Large', price_delta: 20, is_available: true, display_order: 2 },
        { id: 'a', name: 'Small', price_delta: 0, is_available: false, display_order: 0 },
        { id: 'c', name: 'Regular', price_delta: 0, is_available: true, display_order: 1 },
      ],
    }]
    const { lines, chosen, skipped } = mealLines([pick('naan', 6), pick('dal', 1)], [item('naan'), item('dal')], groups)
    expect(lines.map((l) => [l.menuItem.id, l.quantity, l.selection.map((s) => s.name)])).toEqual([['naan', 6, ['Regular']], ['dal', 1, []]])
    expect(chosen).toEqual(['naan: Regular'])
    expect(skipped).toEqual([])
  })

  it('leaves out dishes that are no longer available', () => {
    const { lines, skipped } = mealLines([pick('dal', 1), pick('gone', 1)], [item('dal', { is_available: false })], [])
    expect(lines).toEqual([])
    expect(skipped).toEqual(['dal', 'gone'])
  })
})
