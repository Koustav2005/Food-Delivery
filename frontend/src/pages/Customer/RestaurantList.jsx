import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CakeSlice, Coffee, CupSoda, Heart, Pizza, Salad, Search, ShieldCheck, Sparkles, Soup, Utensils, Zap } from 'lucide-react'
import { supabase } from '../../utils/supabase'
import {
  FILTERS,
  SORT_OPTIONS,
  discoverRestaurants,
  enrichRestaurant,
  escapeLike,
  topCuisines,
} from '../../lib/restaurantDiscovery'

// Enamel lid colours (like painted tiffin lids), picked stably from the name.
const LID_COLORS = ['#0B5C5E', '#B5452B', '#3B4E8C', '#7A5A12', '#6B3A6E', '#2F6B3A']

const CUISINE_ICONS = {
  pizza: Pizza,
  italian: Pizza,
  cafe: Coffee,
  bakery: CakeSlice,
  desserts: CakeSlice,
  dessert: CakeSlice,
  beverages: CupSoda,
  healthy: Salad,
  chinese: Soup,
  'south indian': Soup,
  'north indian': Soup,
}

function CuisineIcon({ name }) {
  const Icon = CUISINE_ICONS[name.trim().toLowerCase()] ?? Utensils
  return <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
}

function lidColorFor(name) {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  return LID_COLORS[hash % LID_COLORS.length]
}

export default function RestaurantList({ user }) {
  const [restaurants, setRestaurants] = useState([])
  const [stats, setStats] = useState({})
  const [origin, setOrigin] = useState(null)
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [cuisine, setCuisine] = useState(null)
  const [filters, setFilters] = useState([])
  const [sort, setSort] = useState('relevance')
  const [dishState, setDishState] = useState({ q: '', rows: [] })

  useEffect(() => {
    let active = true
    Promise.all([
      supabase.from('restaurants').select('*'),
      supabase.from('restaurant_stats').select('*'),
      user
        ? supabase
            .from('customer_addresses')
            .select('lat, lng, is_default')
            .eq('customer_id', user.id)
            .order('is_default', { ascending: false })
            .limit(1)
        : Promise.resolve({ data: [] }),
    ]).then(([{ data: r }, { data: st }, { data: addr }]) => {
      if (!active) return
      setRestaurants(r ?? [])
      setStats(Object.fromEntries((st ?? []).map((row) => [row.restaurant_id, row])))
      setOrigin(addr?.[0] ? { lat: addr[0].lat, lng: addr[0].lng } : null)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [user])

  // Dish search: debounce, then look up matching menu items across restaurants.
  const trimmed = query.trim()
  useEffect(() => {
    if (trimmed.length < 2) return undefined
    const timer = setTimeout(async () => {
      const { data } = await supabase
        .from('menu_items')
        .select('id, name, price, is_veg, restaurant_id')
        .eq('is_available', true)
        .ilike('name', `%${escapeLike(trimmed)}%`)
        .limit(40)
      setDishState({ q: trimmed, rows: data ?? [] })
    }, 300)
    return () => clearTimeout(timer)
  }, [trimmed])

  const dishes = useMemo(() => (dishState.q === trimmed ? dishState.rows : []), [dishState, trimmed])

  const enriched = useMemo(
    () => restaurants.map((r) => enrichRestaurant(r, stats[r.id], origin)),
    [restaurants, stats, origin],
  )
  const cuisines = useMemo(() => topCuisines(restaurants), [restaurants])
  const byId = useMemo(() => Object.fromEntries(enriched.map((r) => [r.id, r])), [enriched])

  const results = useMemo(
    () =>
      discoverRestaurants(enriched, {
        query,
        cuisine,
        filters,
        sort,
        dishRestaurantIds: dishes.map((d) => d.restaurant_id),
      }),
    [enriched, query, cuisine, filters, sort, dishes],
  )

  // Only show dishes from restaurants that pass the active filters.
  const visibleDishes = useMemo(() => {
    const allowed = new Set(results.map((r) => r.id))
    return dishes.filter((d) => allowed.has(d.restaurant_id))
  }, [dishes, results])

  const toggleFilter = (id) =>
    setFilters((prev) => (prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id]))

  if (loading) return <p className="cd-empty">Finding restaurants near you…</p>

  const distanceSortDisabled = !origin
  const hasActive = Boolean(cuisine) || filters.length > 0 || sort !== 'relevance'

  return (
    <div className="cd-list-page">
      <section className="cd-home-hero">
        <div>
          <span className="cd-eyebrow"><Sparkles size={14} /> Fresh food, closer to home</span>
          <h1>What are you craving today?</h1>
          <p>Discover trusted kitchens, honest prices, and food that arrives happy.</p>
        </div>
        <div className="cd-hero-orbit" aria-hidden="true">
          <span><Soup /></span><span><CupSoda /></span><span><Utensils /></span>
        </div>
      </section>
      <div className="cd-search">
        <Search className="cd-search-icon" size={22} aria-hidden="true" />
        <input
          placeholder="Search restaurants, cuisines or dishes…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {cuisines.length > 0 && (
        <section aria-label="Cuisines">
          <h2 className="cd-section-title">Cuisines</h2>
          <div className="cd-cuisine-row">
            {cuisines.map((name) => (
              <button
                key={name}
                type="button"
                className={`cd-cuisine-tile ${cuisine === name ? 'active' : ''}`}
                aria-pressed={cuisine === name}
                onClick={() => setCuisine(cuisine === name ? null : name)}
              >
                <span aria-hidden="true"><CuisineIcon name={name} /></span>
                {name}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="cd-trust-strip" aria-label="Tiffin promises">
        <span><ShieldCheck size={15} /> Transparent pricing</span>
        <span><Zap size={15} /> Fresh nearby kitchens</span>
        <span><Heart size={15} /> Made for repeat orders</span>
      </div>

      <div className="cd-filter-bar">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`cd-filter-chip ${filters.includes(f.id) ? 'active' : ''}`}
            aria-pressed={filters.includes(f.id)}
            onClick={() => toggleFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
        <label className="cd-sort">
          Sort by
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id} disabled={o.id === 'distance' && distanceSortDisabled}>
                {o.label}
                {o.id === 'distance' && distanceSortDisabled ? ' (add an address)' : ''}
              </option>
            ))}
          </select>
        </label>
        {hasActive && (
          <button
            type="button"
            className="cd-filter-clear"
            onClick={() => {
              setCuisine(null)
              setFilters([])
              setSort('relevance')
            }}
          >
            Clear
          </button>
        )}
      </div>

      {visibleDishes.length > 0 && (
        <section aria-label="Dishes">
          <h2 className="cd-section-title">Dishes</h2>
          <ul className="cd-dish-results">
            {visibleDishes.slice(0, 8).map((d) => (
              <li key={d.id}>
                <Link to={`/restaurant/${d.restaurant_id}`}>
                  <i className={`cd-veg-dot ${d.is_veg ? 'veg' : 'nonveg'}`} aria-hidden="true" />
                  <span className="cd-dish-name">{d.name}</span>
                  <span className="cd-dish-meta">
                    ₹{d.price} · {byId[d.restaurant_id]?.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <h2 className="cd-section-title">
        {results.length} restaurant{results.length === 1 ? '' : 's'}
      </h2>
      {results.length === 0 && <p className="cd-empty">No restaurants match your search and filters.</p>}

      <div className="cd-restaurant-grid">
        {results.map((r) => (
          <Link
            key={r.id}
            to={`/restaurant/${r.id}`}
            className={`cd-restaurant-card ${!r.is_open ? 'closed' : ''}`}
          >
            <div className="cd-restaurant-thumb" style={{ '--lid': lidColorFor(r.name) }}>
              {r.cover_image_url ? (
                <img src={r.cover_image_url} alt="" loading="lazy" />
              ) : (
                <span>{r.name.trim()[0]?.toUpperCase() ?? '?'}</span>
              )}
              {!r.is_open && <span className="cd-closed-badge">Closed</span>}
              {r.pureVeg && <span className="cd-veg-badge">Pure Veg</span>}
            </div>
            <div className="cd-restaurant-info">
              <div className="cd-card-title-row">
                <h3>{r.name}</h3>
                {r.avgRating != null ? (
                  <span className="cd-rating" title={`${r.ratingCount} ratings`}>
                    ★ {r.avgRating.toFixed(1)}
                  </span>
                ) : (
                  <span className="cd-rating new">New</span>
                )}
              </div>
              <p>{[r.address_line, r.city].filter(Boolean).join(', ')}</p>
              {r.cuisine_tags?.length > 0 && (
                <div className="cd-chip-row">
                  {r.cuisine_tags.slice(0, 3).map((tag) => (
                    <span key={tag} className="cd-chip">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              <div className="cd-card-meta">
                <span className="cd-prep-time">
                  {r.eta.min}–{r.eta.max} min
                </span>
                {r.distanceKm != null && <span>{r.distanceKm.toFixed(1)} km</span>}
                {r.costForTwo != null && <span>₹{r.costForTwo} for two</span>}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
