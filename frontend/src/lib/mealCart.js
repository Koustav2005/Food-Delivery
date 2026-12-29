// Turns a suggested meal into cart lines.
import { toSelection } from './cartOptions'

/**
 * `picks` are the suggested dishes with quantities; `items` and `groups` are
 * their current rows from the database. Required choices get the first
 * available option, as the dish's own page does.
 */
export function mealLines(picks, items, groups) {
  const lines = []
  const chosen = []
  const skipped = []
  for (const pick of picks) {
    const item = items.find((i) => i.id === pick.id && i.is_available)
    const required = groups.filter((g) => g.menu_item_id === pick.id && g.min_select > 0)
    const selection = required.flatMap((group) =>
      [...(group.menu_options ?? [])]
        .filter((o) => o.is_available)
        .sort((a, b) => a.display_order - b.display_order)
        .slice(0, group.min_select)
        .map((o) => toSelection(group, o)),
    )
    if (!item || selection.length < required.reduce((sum, g) => sum + g.min_select, 0)) {
      skipped.push(pick.name)
      continue
    }
    if (selection.length) chosen.push(`${item.name}: ${selection.map((s) => s.name).join(', ')}`)
    lines.push({ menuItem: item, quantity: pick.quantity, selection })
  }
  return { lines, chosen, skipped }
}
