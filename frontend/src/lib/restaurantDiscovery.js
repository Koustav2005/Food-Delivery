// Pure helpers for restaurant discovery (sort / filter / ETA / bestseller).
// Kept free of React and Supabase so they can be unit-tested.

const EARTH_RADIUS_KM = 6371
// Average rider speed in city traffic (km/h) -> minutes per km.
const MINUTES_PER_KM = 60 / 25
const ETA_BUFFER_MINUTES = 5

export function haversineKm(a, b) {
  if (!a || !b || a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null
  const rad = (d) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

// Delivery time shown on a card: kitchen prep + riding time (+ small buffer).
// Without a known distance we assume a typical ~3 km trip so cards still get an ETA.
export function estimateEta(prepMinutes, distanceKm) {
  const km = distanceKm ?? 3
  const base = Number(prepMinutes) + Math.round(km * MINUTES_PER_KM) + ETA_BUFFER_MINUTES
  // Round to the nearest 5 so the range looks natural ("30-35 min").
  const min = Math.round(base / 5) * 5
  return { min, max: min + 5 }
}

export const SORT_OPTIONS = [
  { id: 'relevance', label: 'Relevance' },
  { id: 'rating', label: 'Rating' },
  { id: 'time', label: 'Delivery time' },
  { id: 'cost', label: 'Cost: low to high' },
  { id: 'distance', label: 'Distance' },
]

export const FILTERS = [
  { id: 'open', label: 'Open now' },
  { id: 'veg', label: 'Pure Veg' },
  { id: 'rating4', label: 'Rating 4.0+' },
  { id: 'fast', label: 'Under 30 min' },
]

// Merge a raw restaurants row with its stats row and the customer's location.
export function enrichRestaurant(restaurant, stats, origin) {
  const distanceKm = haversineKm(origin, { lat: restaurant.lat, lng: restaurant.lng })
  return {
    ...restaurant,
    avgRating: stats?.avg_rating != null ? Number(stats.avg_rating) : null,
    ratingCount: stats?.rating_count ?? 0,
    costForTwo: stats?.cost_for_two ?? null,
    pureVeg: Boolean(stats?.pure_veg),
    distanceKm,
    eta: estimateEta(restaurant.avg_prep_minutes, distanceKm),
  }
}

export function matchesFilter(r, filterId) {
  switch (filterId) {
    case 'open':
      return r.is_open
    case 'veg':
      return r.pureVeg
    case 'rating4':
      return r.avgRating != null && r.avgRating >= 4
    case 'fast':
      return r.eta.max <= 30
    default:
      return true
  }
}

// null values (no rating / no distance / no cost) always sort last.
function byNumber(get, direction = 1) {
  return (a, b) => {
    const x = get(a)
    const y = get(b)
    if (x == null && y == null) return 0
    if (x == null) return 1
    if (y == null) return -1
    return (x - y) * direction
  }
}

const SORTERS = {
  relevance: (a, b) => Number(b.is_open) - Number(a.is_open) || a.name.localeCompare(b.name),
  rating: byNumber((r) => r.avgRating, -1),
  time: byNumber((r) => r.eta.min),
  cost: byNumber((r) => r.costForTwo),
  distance: byNumber((r) => r.distanceKm),
}

export function discoverRestaurants(restaurants, { query = '', cuisine = null, filters = [], sort = 'relevance', dishRestaurantIds = null }) {
  const q = query.trim().toLowerCase()
  const dishIds = dishRestaurantIds ? new Set(dishRestaurantIds) : new Set()

  return restaurants
    .filter((r) => {
      if (q) {
        const textMatch =
          r.name.toLowerCase().includes(q) ||
          r.city?.toLowerCase().includes(q) ||
          r.cuisine_tags?.some((t) => t.toLowerCase().includes(q))
        if (!textMatch && !dishIds.has(r.id)) return false
      }
      if (cuisine && !r.cuisine_tags?.some((t) => t.toLowerCase() === cuisine.toLowerCase())) return false
      return filters.every((f) => matchesFilter(r, f))
    })
    .sort((a, b) => (SORTERS[sort] ?? SORTERS.relevance)(a, b) || SORTERS.relevance(a, b))
}

// Most common cuisines across restaurants, for the tile row.
export function topCuisines(restaurants, limit = 8) {
  const counts = new Map()
  for (const r of restaurants) {
    for (const tag of r.cuisine_tags ?? []) {
      const key = tag.trim()
      if (!key) continue
      const lower = key.toLowerCase()
      const entry = counts.get(lower) ?? { name: key, count: 0 }
      entry.count += 1
      counts.set(lower, entry)
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((e) => e.name)
}

const CUISINE_EMOJI = {
  'north indian': '🍛',
  'south indian': '🥘',
  indian: '🍛',
  chinese: '🥡',
  italian: '🍝',
  pizza: '🍕',
  burger: '🍔',
  biryani: '🍚',
  desserts: '🍰',
  dessert: '🍰',
  'fast food': '🍟',
  mexican: '🌮',
  japanese: '🍣',
  thai: '🍜',
  healthy: '🥗',
  beverages: '🥤',
  cafe: '☕',
  bakery: '🥐',
}

export function cuisineEmoji(name) {
  return CUISINE_EMOJI[name.trim().toLowerCase()] ?? '🍽️'
}

// A dish is a "Bestseller" if it is one of the restaurant's top 3 by units
// delivered AND has been ordered enough times to mean something.
export const BESTSELLER_MIN_ORDERS = 5
export const BESTSELLER_TOP_N = 3

export function bestsellerIds(popularityRows, restaurantId) {
  return new Set(
    popularityRows
      .filter((p) => p.restaurant_id === restaurantId && p.times_ordered >= BESTSELLER_MIN_ORDERS)
      .sort((a, b) => b.times_ordered - a.times_ordered)
      .slice(0, BESTSELLER_TOP_N)
      .map((p) => p.menu_item_id),
  )
}

// Escape % _ \ so user text is matched literally inside an ILIKE pattern.
export function escapeLike(text) {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`)
}
