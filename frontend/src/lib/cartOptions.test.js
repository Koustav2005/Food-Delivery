import { describe, expect, it } from 'vitest'
import {
  describeOptions,
  lineIdFor,
  toOrderOptions,
  toSelection,
  unitPriceFor,
  validateSelection,
} from './cartOptions'

const sizeGroup = {
  id: 'g-size',
  name: 'Size',
  min_select: 1,
  max_select: 1,
  menu_options: [
    { id: 'o-half', name: 'Half', price_delta: 0 },
    { id: 'o-full', name: 'Full', price_delta: '40.00' },
  ],
}
const extrasGroup = {
  id: 'g-extra',
  name: 'Extras',
  min_select: 0,
  max_select: 2,
  menu_options: [
    { id: 'o-cheese', name: 'Cheese', price_delta: 20 },
    { id: 'o-egg', name: 'Egg', price_delta: 15 },
    { id: 'o-raita', name: 'Raita', price_delta: 10 },
  ],
}

describe('toSelection', () => {
  it('snapshots the group and option and coerces the price to a number', () => {
    expect(toSelection(sizeGroup, sizeGroup.menu_options[1])).toEqual({
      groupId: 'g-size',
      groupName: 'Size',
      optionId: 'o-full',
      name: 'Full',
      price: 40,
    })
  })
})

describe('lineIdFor', () => {
  it('is just the item id when nothing is customized (keeps old carts valid)', () => {
    expect(lineIdFor('item-1', [])).toBe('item-1')
    expect(lineIdFor('item-1')).toBe('item-1')
  })

  it('is the same regardless of the order options were picked', () => {
    const a = toSelection(extrasGroup, extrasGroup.menu_options[0])
    const b = toSelection(extrasGroup, extrasGroup.menu_options[1])
    expect(lineIdFor('item-1', [a, b])).toBe(lineIdFor('item-1', [b, a]))
  })

  it('differs when the chosen options differ', () => {
    const half = toSelection(sizeGroup, sizeGroup.menu_options[0])
    const full = toSelection(sizeGroup, sizeGroup.menu_options[1])
    expect(lineIdFor('item-1', [half])).not.toBe(lineIdFor('item-1', [full]))
  })
})

describe('unitPriceFor', () => {
  it('adds every option delta to the base price', () => {
    const selection = [
      toSelection(sizeGroup, sizeGroup.menu_options[1]),
      toSelection(extrasGroup, extrasGroup.menu_options[0]),
    ]
    expect(unitPriceFor(100, selection)).toBe(160)
  })

  it('returns the base price when there are no options', () => {
    expect(unitPriceFor('99.5')).toBe(99.5)
  })

  it('avoids floating point drift', () => {
    const selection = [{ price: 0.1 }, { price: 0.2 }]
    expect(unitPriceFor(0, selection)).toBe(0.3)
  })
})

describe('validateSelection', () => {
  const groups = [sizeGroup, extrasGroup]

  it('flags a required group with nothing picked', () => {
    expect(validateSelection(groups, [])).toEqual({ 'g-size': 'Choose 1 option' })
  })

  it('accepts a valid selection', () => {
    const selection = [toSelection(sizeGroup, sizeGroup.menu_options[0])]
    expect(validateSelection(groups, selection)).toEqual({})
  })

  it('flags too many picks in a group', () => {
    const selection = [
      toSelection(sizeGroup, sizeGroup.menu_options[0]),
      ...extrasGroup.menu_options.map((o) => toSelection(extrasGroup, o)),
    ]
    expect(validateSelection(groups, selection)).toEqual({ 'g-extra': 'Choose up to 2 options' })
  })
})

describe('order snapshot helpers', () => {
  const selection = [
    toSelection(sizeGroup, sizeGroup.menu_options[1]),
    toSelection(extrasGroup, extrasGroup.menu_options[0]),
  ]

  it('builds the order_items.options snapshot', () => {
    expect(toOrderOptions(selection)).toEqual([
      { group: 'Size', name: 'Full', price: 40 },
      { group: 'Extras', name: 'Cheese', price: 20 },
    ])
  })

  it('describes options as a comma list', () => {
    expect(describeOptions(selection)).toBe('Full, Cheese')
  })
})
