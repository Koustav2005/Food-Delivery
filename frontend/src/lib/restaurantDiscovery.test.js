import { describe, expect, it } from 'vitest'
import {
  bestsellerIds,
  discoverRestaurants,
  enrichRestaurant,
  escapeLike,
  estimateEta,
  haversineKm,
  topCuisines,
} from './restaurantDiscovery'

const origin = { lat: 12.9716, lng: 77.5946 }

const make = (over = {}, stats = {}, at = origin) =>
  enrichRestaurant(
    {
      id: over.id ?? over.name,
      name: 'X',
      city: 'Bengaluru',
      cuisine_tags: [],
      is_open: true,
      avg_prep_minutes: 20,
      lat: at.lat,
      lng: at.lng,
      ...over,
    },
    stats,
    origin,
  )

describe('haversineKm', () => {
  it('is 0 for the same point and roughly right for a known pair', () => {
    expect(haversineKm(origin, origin)).toBeCloseTo(0, 5)
    // Bengaluru -> Chennai is ~290 km as the crow flies
    const km = haversineKm(origin, { lat: 13.0827, lng: 80.2707 })
    expect(km).toBeGreaterThan(280)
    expect(km).toBeLessThan(300)
  })

  it('returns null when a coordinate is missing', () => {
    expect(haversineKm(null, origin)).toBeNull()
    expect(haversineKm(origin, { lat: null, lng: 1 })).toBeNull()
  })
})

describe('estimateEta', () => {
  it('adds prep, travel and a buffer, as a 5-minute range', () => {
    // 20 prep + round(5km * 2.4)=12 + 5 buffer = 37 -> 35
    expect(estimateEta(20, 5)).toEqual({ min: 35, max: 40 })
  })

  it('assumes a typical trip when distance is unknown', () => {
    expect(estimateEta(20, null)).toEqual(estimateEta(20, 3))
  })
})

describe('discoverRestaurants', () => {
  const a = make({ name: 'Alpha', cuisine_tags: ['Biryani'] }, { avg_rating: 4.5, cost_for_two: 500, pure_veg: false })
  const b = make({ name: 'Bravo', cuisine_tags: ['Pizza'], is_open: false }, { avg_rating: 3.2, cost_for_two: 300, pure_veg: true })
  const c = make({ name: 'Charlie', avg_prep_minutes: 40 }, {})
  const all = [a, b, c]
  const names = (list) => list.map((r) => r.name)

  it('default relevance puts open restaurants first, then alphabetical', () => {
    expect(names(discoverRestaurants(all, {}))).toEqual(['Alpha', 'Charlie', 'Bravo'])
  })

  it('sorts by rating high to low with unrated last', () => {
    expect(names(discoverRestaurants(all, { sort: 'rating' }))).toEqual(['Alpha', 'Bravo', 'Charlie'])
  })

  it('sorts by cost low to high with unknown cost last', () => {
    expect(names(discoverRestaurants(all, { sort: 'cost' }))).toEqual(['Bravo', 'Alpha', 'Charlie'])
  })

  it('sorts by delivery time', () => {
    expect(names(discoverRestaurants(all, { sort: 'time' })).at(-1)).toBe('Charlie')
  })

  it('filters: open, pure veg, rating 4+, under 30 min', () => {
    expect(names(discoverRestaurants(all, { filters: ['open'] }))).toEqual(['Alpha', 'Charlie'])
    expect(names(discoverRestaurants(all, { filters: ['veg'] }))).toEqual(['Bravo'])
    expect(names(discoverRestaurants(all, { filters: ['rating4'] }))).toEqual(['Alpha'])
    expect(names(discoverRestaurants(all, { filters: ['fast'] }))).toEqual(['Alpha', 'Bravo'])
  })

  it('combines filters with AND', () => {
    expect(names(discoverRestaurants(all, { filters: ['open', 'rating4'] }))).toEqual(['Alpha'])
  })

  it('filters by cuisine, case-insensitively', () => {
    expect(names(discoverRestaurants(all, { cuisine: 'pizza' }))).toEqual(['Bravo'])
  })

  it('text search matches name, cuisine, or a restaurant that serves a matching dish', () => {
    expect(names(discoverRestaurants(all, { query: 'bir' }))).toEqual(['Alpha'])
    expect(names(discoverRestaurants(all, { query: 'paneer' }))).toEqual([])
    expect(names(discoverRestaurants(all, { query: 'paneer', dishRestaurantIds: ['Charlie'] }))).toEqual(['Charlie'])
  })
})

describe('topCuisines', () => {
  it('ranks by frequency, merging different casing', () => {
    const list = [
      { cuisine_tags: ['Pizza', 'Italian'] },
      { cuisine_tags: ['pizza'] },
      { cuisine_tags: ['Chinese'] },
    ]
    expect(topCuisines(list, 2)).toEqual(['Pizza', 'Chinese'])
  })
})

describe('bestsellerIds', () => {
  const rows = [
    { menu_item_id: 'a', restaurant_id: 'r1', times_ordered: 30 },
    { menu_item_id: 'b', restaurant_id: 'r1', times_ordered: 20 },
    { menu_item_id: 'c', restaurant_id: 'r1', times_ordered: 10 },
    { menu_item_id: 'd', restaurant_id: 'r1', times_ordered: 6 },
    { menu_item_id: 'e', restaurant_id: 'r1', times_ordered: 2 },
    { menu_item_id: 'z', restaurant_id: 'r2', times_ordered: 99 },
  ]

  it('picks the top 3 for that restaurant only', () => {
    expect([...bestsellerIds(rows, 'r1')]).toEqual(['a', 'b', 'c'])
  })

  it('ignores items ordered too few times', () => {
    expect(bestsellerIds([{ menu_item_id: 'e', restaurant_id: 'r1', times_ordered: 2 }], 'r1').size).toBe(0)
  })
})

describe('escapeLike', () => {
  it('escapes wildcard characters so they match literally', () => {
    expect(escapeLike('100%_off\\')).toBe('100\\%\\_off\\\\')
  })
})
