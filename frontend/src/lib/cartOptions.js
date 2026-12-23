// Helpers for item customization (variants + add-ons).
//
// A "group" is { id, name, min_select, max_select, menu_options: [...] } and
// an option is { id, name, price_delta, is_available }.
// A "selection" is the flat list the customer picked, each entry shaped like
// { groupId, groupName, optionId, name, price } — this is also the snapshot
// stored on the cart line and in order_items.options.

export function toSelection(group, option) {
  return {
    groupId: group.id,
    groupName: group.name,
    optionId: option.id,
    name: option.name,
    price: Number(option.price_delta) || 0,
  }
}

// Same item with the same options must merge into one cart line; any
// difference in options is a separate line.
export function lineIdFor(menuItemId, selection = []) {
  if (selection.length === 0) return menuItemId
  const optionIds = selection.map((s) => s.optionId).sort()
  return `${menuItemId}:${optionIds.join(',')}`
}

export function unitPriceFor(basePrice, selection = []) {
  const extras = selection.reduce((sum, s) => sum + s.price, 0)
  return Math.round((Number(basePrice) + extras) * 100) / 100
}

// Returns { [groupId]: message } for every group whose rule is broken.
// An empty object means the selection is valid.
export function validateSelection(groups, selection) {
  const errors = {}
  for (const group of groups) {
    const picked = selection.filter((s) => s.groupId === group.id).length
    if (picked < group.min_select) {
      errors[group.id] =
        group.min_select === 1 ? `Choose 1 option` : `Choose at least ${group.min_select} options`
    } else if (picked > group.max_select) {
      errors[group.id] = `Choose up to ${group.max_select} options`
    }
  }
  return errors
}

// Shape stored in order_items.options (human-readable snapshot).
export function toOrderOptions(selection = []) {
  return selection.map((s) => ({ group: s.groupName, name: s.name, price: s.price }))
}

export function describeOptions(selection = []) {
  return selection.map((s) => s.name).join(', ')
}
