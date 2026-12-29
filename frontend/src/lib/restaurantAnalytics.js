// Turns a restaurant's orders into the numbers the Analytics tab draws.
// "Sales" is the food value (subtotal) of delivered orders: the delivery fee and
// tip belong to the delivery partner.

const DAY = 86_400_000
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const sum = (list, fn) => list.reduce((total, x) => total + fn(x), 0)
const startOfDay = (time) => new Date(time).setHours(0, 0, 0, 0)
const mondayFirst = (date) => (date.getDay() + 6) % 7

// Steps by calendar day, so a daylight-saving change can't skip or repeat one.
const addDays = (time, days) => {
  const d = new Date(time)
  d.setDate(d.getDate() + days)
  return d.getTime()
}

function totals(orders) {
  const delivered = orders.filter((o) => o.status === 'DELIVERED')
  const sales = sum(delivered, (o) => Number(o.subtotal))
  return {
    sales,
    delivered: delivered.length,
    orders: orders.length,
    average: delivered.length ? sales / delivered.length : 0,
  }
}

// Percentage change, or null when there is nothing to compare with.
export const change = (now, before) => (before ? ((now - before) / before) * 100 : null)

function slices(map, limit = 5) {
  const sorted = [...map].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value)
  if (sorted.length <= limit) return sorted
  const rest = sum(sorted.slice(limit - 1), (s) => s.value)
  return [...sorted.slice(0, limit - 1), { label: 'Other', value: rest }]
}

const add = (map, key, value) => map.set(key, (map.get(key) ?? 0) + value)

function averageMinutes(orders, from, to) {
  const spans = orders
    .filter((o) => o[from] && o[to])
    .map((o) => (Date.parse(o[to]) - Date.parse(o[from])) / 60_000)
    .filter((m) => m >= 0)
  return spans.length ? sum(spans, (m) => m) / spans.length : null
}

/**
 * @param days  length of the period ending today, or null for all time
 */
export function summarise({ orders, menu = [], ratings = [], days, now = Date.now() }) {
  const today = startOfDay(now)
  const oldest = orders.length ? startOfDay(Math.min(...orders.map((o) => Date.parse(o.placed_at)))) : today
  const from = days ? addDays(today, -(days - 1)) : oldest
  const current = orders.filter((o) => Date.parse(o.placed_at) >= from)
  const previousFrom = days ? addDays(from, -days) : null
  const previous = days
    ? orders.filter((o) => Date.parse(o.placed_at) >= previousFrom && Date.parse(o.placed_at) < from)
    : []
  const delivered = current.filter((o) => o.status === 'DELIVERED')

  // One point per day; per week when the period is too long to read day by day.
  const span = Math.round((today - from) / DAY) + 1
  const step = span > 60 ? 7 : 1
  const trend = []
  for (let start = from; start <= today; start = addDays(start, step)) {
    const end = addDays(start, step)
    const inside = delivered.filter((o) => {
      const t = Date.parse(o.placed_at)
      return t >= start && t < end
    })
    trend.push({ start, sales: sum(inside, (o) => Number(o.subtotal)), orders: inside.length })
  }

  const menuById = new Map(menu.map((m) => [m.id, m]))
  const dishes = new Map()
  const categories = new Map()
  const diet = new Map([['Veg', 0], ['Non-veg', 0]])
  for (const order of delivered) {
    for (const line of order.order_items ?? []) {
      const item = menuById.get(line.menu_item_id)
      const value = Number(line.unit_price) * line.quantity
      const dish = dishes.get(line.item_name) ?? { label: line.item_name, quantity: 0, value: 0 }
      dish.quantity += line.quantity
      dish.value += value
      dishes.set(line.item_name, dish)
      add(categories, item?.menu_categories?.name ?? 'Uncategorised', value)
      if (item) add(diet, item.is_veg ? 'Veg' : 'Non-veg', line.quantity)
    }
  }

  const outcomes = [
    { label: 'Delivered', statuses: ['DELIVERED'] },
    { label: 'In progress', statuses: ['PLACED', 'RESTAURANT_ACCEPTED', 'PREPARING', 'READY', 'DRIVER_ASSIGNED', 'PICKED_UP'] },
    { label: 'Rejected', statuses: ['RESTAURANT_REJECTED'] },
    { label: 'Cancelled', statuses: ['CANCELLED'] },
  ].map(({ label, statuses }) => ({ label, value: current.filter((o) => statuses.includes(o.status)).length }))

  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, value: 0 }))
  const heat = WEEKDAYS.map(() => Array(24).fill(0))
  for (const order of current) {
    const date = new Date(order.placed_at)
    hours[date.getHours()].value += 1
    heat[mondayFirst(date)][date.getHours()] += 1
  }

  const scores = ratings.filter((r) => Date.parse(r.created_at) >= from)
  const stars = [5, 4, 3, 2, 1].map((n) => ({ label: `${n} ★`, value: scores.filter((r) => r.rating === n).length }))

  return {
    now: totals(current),
    before: days ? totals(previous) : null,
    trend,
    step,
    topDishes: [...dishes.values()].sort((a, b) => b.quantity - a.quantity || b.value - a.value).slice(0, 6),
    categories: slices(categories),
    diet: [...diet].map(([label, value]) => ({ label, value })),
    outcomes,
    hours,
    heat,
    stars,
    rating: scores.length ? sum(scores, (r) => r.rating) / scores.length : null,
    ratingCount: scores.length,
    acceptMinutes: averageMinutes(current, 'placed_at', 'accepted_at'),
    prepMinutes: averageMinutes(current, 'accepted_at', 'ready_at'),
  }
}
