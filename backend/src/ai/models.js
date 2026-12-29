// Small statistical models trained on the fly from this app's own orders.
// No API calls, no personal data leaves the server.

const DAY = 86_400_000
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// The server runs in UTC; `offset` is the browser's getTimezoneOffset().
const local = (time, offset = 0) => new Date(new Date(time).getTime() - offset * 60_000)

const bump = (map, key, by = 1) => map.set(key, (map.get(key) ?? 0) + by)
const top = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n)
const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b)
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null
}

/**
 * Ranks dishes for one customer: what is popular overall, pushed up by the
 * restaurants they return to, their veg habit and their favourite dishes.
 */
function recommend({ customerId, orders, menu, limit = 8 }) {
  const byId = new Map(menu.map((m) => [m.id, m]))
  const popular = new Map()
  const mine = new Map()
  const myRestaurants = new Map()
  let myVeg = 0
  let myTotal = 0

  for (const order of orders) {
    for (const line of order.order_items ?? []) {
      const item = byId.get(line.menu_item_id)
      if (!item) continue
      bump(popular, item.id, line.quantity)
      if (order.customer_id !== customerId) continue
      bump(mine, item.id, line.quantity)
      bump(myRestaurants, item.restaurant_id, line.quantity)
      myTotal += line.quantity
      if (item.is_veg) myVeg += line.quantity
    }
  }

  const vegOnly = myTotal >= 3 && myVeg === myTotal
  const max = Math.max(...popular.values(), 1)
  const scored = menu
    .filter((m) => m.is_available && !(vegOnly && !m.is_veg))
    .map((m) => {
      const loyalty = (myRestaurants.get(m.restaurant_id) ?? 0) / (myTotal || 1)
      const reason = mine.has(m.id) ? 'You ordered this before' : loyalty ? 'From a place you like' : 'Popular right now'
      const score = (popular.get(m.id) ?? 0) / max + loyalty + (mine.has(m.id) ? 0.5 : 0)
      return { item: m, score, reason }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)

  // No more than three from one kitchen, so the list stays varied.
  const perPlace = new Map()
  return scored
    .filter(({ item }) => {
      bump(perPlace, item.restaurant_id)
      return perPlace.get(item.restaurant_id) <= 3
    })
    .slice(0, limit)
}

/** Dishes most often bought in the same order as the ones in the cart. */
function pairsWith({ itemIds, orders, menu, limit = 3 }) {
  const inCart = new Set(itemIds)
  const together = new Map()
  for (const order of orders) {
    const ids = new Set((order.order_items ?? []).map((l) => l.menu_item_id))
    if (![...ids].some((id) => inCart.has(id))) continue
    for (const id of ids) if (!inCart.has(id)) bump(together, id)
  }
  const byId = new Map(menu.map((m) => [m.id, m]))
  return top(together, together.size)
    .map(([id]) => byId.get(id))
    .filter((m) => m?.is_available)
    .slice(0, limit)
}

function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 12_742 * Math.asin(Math.sqrt(h))
}

/** Minutes until food arrives: this kitchen's real cooking times plus the ride. */
function estimateDelivery({ restaurant, orders, address }) {
  const cooking = orders
    .filter((o) => o.accepted_at && o.ready_at)
    .map((o) => (Date.parse(o.ready_at) - Date.parse(o.accepted_at)) / 60_000)
    .filter((m) => m > 0 && m < 180)
  // Too few real timings: trust what the restaurant says.
  const prep = cooking.length >= 5 ? median(cooking) : restaurant.avg_prep_minutes
  const km = address?.lat != null ? distanceKm(restaurant, address) : 3
  const total = prep + 5 + Math.min(km, 15) * 3
  return { low: Math.round(total - 4), high: Math.round(total + 6), basedOnHistory: cooking.length >= 5 }
}

/** Expected orders for the next 7 days, weighting recent weeks more. */
function forecast({ orders, now = Date.now(), offset = 0 }) {
  const dayNumber = (t) => Math.floor(local(t, offset).getTime() / DAY)
  const today = dayNumber(now)
  const first = orders.length ? Math.min(...orders.map((o) => dayNumber(o.placed_at))) : today
  const weeks = Math.min(Math.ceil((today - first) / 7), 8)
  const counted = orders.filter((o) => !['CANCELLED', 'RESTAURANT_REJECTED'].includes(o.status))

  const days = []
  for (let ahead = 1; ahead <= 7; ahead++) {
    const day = today + ahead
    let weightSum = 0
    let orderSum = 0
    const dishes = new Map()
    for (let back = 1; back <= weeks; back++) {
      const same = day - back * 7
      if (same < first || same >= today) continue // no data, or not a full day yet
      const weight = 0.8 ** (back - 1)
      weightSum += weight
      for (const order of counted.filter((o) => dayNumber(o.placed_at) === same)) {
        orderSum += weight
        for (const line of order.order_items ?? []) bump(dishes, line.item_name, line.quantity * weight)
      }
    }
    days.push({
      weekday: WEEKDAYS[new Date(day * DAY).getUTCDay()],
      orders: weightSum ? Math.round(orderSum / weightSum) : 0,
      dishes: top(dishes, 5)
        .map(([name, n]) => ({ name, quantity: Math.ceil(n / weightSum) }))
        .filter((d) => d.quantity > 0),
    })
  }
  return { weeks, days }
}

/** When and where delivery work tends to appear, plus this rider's own pay. */
function driverInsights({ orders, restaurants, payouts, now = Date.now(), offset = 0 }) {
  const here = local(now, offset)
  const weekday = here.getUTCDay()
  const hour = here.getUTCHours()
  const hours = Array(24).fill(0)
  const kitchens = new Map()
  for (const order of orders) {
    const placed = local(order.placed_at, offset)
    if (placed.getUTCDay() === weekday) hours[placed.getUTCHours()] += 1
    const h = placed.getUTCHours()
    if (h >= hour && h <= hour + 2) bump(kitchens, order.restaurant_id)
  }
  // Best non-overlapping three-hour windows today.
  const windows = hours
    .map((_, start) => ({ start, orders: (hours[start] ?? 0) + (hours[start + 1] ?? 0) + (hours[start + 2] ?? 0) }))
    .filter((w) => w.start <= 21 && w.orders > 0)
    .sort((a, b) => b.orders - a.orders)
    .reduce((best, w) => (best.length < 2 && best.every((b) => Math.abs(b.start - w.start) >= 3) ? [...best, w] : best), [])

  const byId = new Map(restaurants.map((r) => [r.id, r]))
  const perTrip = payouts.length ? payouts.reduce((sum, p) => sum + Number(p.amount), 0) / payouts.length : null
  return {
    weekday: WEEKDAYS[weekday],
    hours,
    windows,
    hotspots: top(kitchens, 3)
      .map(([id, count]) => ({ ...byId.get(id), orders: count }))
      .filter((r) => r.name),
    perTrip,
    trips: payouts.length,
  }
}

/**
 * Picks the dishes worth showing the language model for one question, so the
 * prompt stays small: honours a price limit and veg, then matches words.
 */
function shortlist({ question, dishes, limit = 80 }) {
  const text = question.toLowerCase()
  const budget = Number(text.match(/(?:under|below|less than|within|upto|up to|₹|rs\.?)\s*₹?\s*(\d{2,5})/)?.[1]) || null
  const veg = /\bveg(etarian)?\b/.test(text) && !/non[- ]?veg/.test(text)
  const words = text.match(/\p{L}{3,}/gu) ?? []
  const score = (d) => words.filter((w) => d.text.toLowerCase().includes(w)).length
  const fits = dishes.filter((d) => (!budget || d.price <= budget) && (!veg || d.isVeg))
  return fits
    .map((d, i) => ({ d, i, score: score(d) }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.d)
}

module.exports = { shortlist, recommend, pairsWith, estimateDelivery, forecast, driverInsights, distanceKm }
