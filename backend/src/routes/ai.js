const express = require('express')
const { supabaseAdmin: db } = require('../supabaseAdmin')
const { generateJson, enabled, AiError, s } = require('../ai/llm')
const { scanMenu } = require('../ai/menuScan')
const { findPhoto } = require('../ai/dishPhotos')
const { mealRequest, planMeal } = require('../ai/mealPlanner')
const { requireRole } = require('../ai/guard')
const models = require('../ai/models')

const DAY = 86_400_000
const MAX_ROWS = 5000
const since = (days) => new Date(Date.now() - days * DAY).toISOString()
const clip = (value, length) => String(value ?? '').slice(0, length)
const tz = (req) => {
  const n = Number(req.query.tz)
  return Number.isFinite(n) && Math.abs(n) <= 840 ? n : 0
}

async function rows(query) {
  const all = []
  for (let from = 0; from < MAX_ROWS; from += 1000) {
    const { data, error } = await query().range(from, from + 999)
    if (error) throw new Error(error.message)
    all.push(...data)
    if (data.length < 1000) break
  }
  return all
}

const recentOrders = (days, columns, narrow = (q) => q) =>
  rows(() => narrow(db.from('orders').select(columns).gte('placed_at', since(days))).order('placed_at', { ascending: false }))
const fullMenu = () =>
  rows(() => db.from('menu_items').select('id, restaurant_id, name, price, is_veg, is_available, image_url').order('id'))
const allRestaurants = () => rows(() => db.from('restaurants').select('id, name, cuisine_tags, is_open, lat, lng').order('id'))

// Cached answers, so opening a page twice does not call the model twice.
const cache = new Map()
async function cached(key, ttl, make) {
  const hit = cache.get(key)
  if (hit && hit.until > Date.now()) return hit.value
  const value = await make()
  if (cache.size > 500) cache.clear()
  cache.set(key, { value, until: Date.now() + ttl })
  return value
}

const handle = (fn) => async (req, res) => {
  try {
    res.json(await fn(req))
  } catch (error) {
    const status = error instanceof AiError ? error.status : 500
    if (status === 500) console.error('[ai]', req.path, error.message)
    res.status(status).json({ reason: status === 500 ? 'Something went wrong. Please try again.' : error.message })
  }
}

function imageFrom(body) {
  const { image, mime } = body ?? {}
  if (!/^image\/(jpeg|png|webp)$/.test(mime) || typeof image !== 'string' || !image || image.length > 2_800_000) {
    throw new AiError(400, 'Send a JPEG, PNG or WebP photo under 2 MB.')
  }
  return { data: image, mime }
}

const withPlace = (item, places) => ({
  id: item.id,
  name: item.name,
  price: Number(item.price),
  isVeg: item.is_veg,
  image: item.image_url,
  restaurantId: item.restaurant_id,
  restaurant: places.get(item.restaurant_id)?.name ?? 'Restaurant',
})

function createAiRouter() {
  const router = express.Router()
  const customer = requireRole('customer')
  const owner = requireRole('restaurant')
  const rider = requireRole('driver')

  router.get('/status', (_req, res) => res.json({ llm: enabled() }))

  // ---------- Customers ----------

  router.get('/recommendations', customer, handle(async (req) => {
    const [orders, menu, restaurants] = await Promise.all([
      recentOrders(90, 'customer_id, order_items(menu_item_id, quantity)'),
      fullMenu(),
      allRestaurants(),
    ])
    const places = new Map(restaurants.map((r) => [r.id, r]))
    const open = menu.filter((m) => places.get(m.restaurant_id)?.is_open)
    return models
      .recommend({ customerId: req.user.id, orders, menu: open })
      .map(({ item, reason }) => ({ ...withPlace(item, places), reason }))
  }))

  router.post('/pairs', customer, handle(async (req) => {
    const itemIds = (Array.isArray(req.body?.itemIds) ? req.body.itemIds : []).slice(0, 30)
    const [menu, restaurants] = await Promise.all([fullMenu(), allRestaurants()])
    const place = menu.find((m) => itemIds.includes(m.id))?.restaurant_id
    if (!place) return []
    const orders = await recentOrders(90, 'order_items(menu_item_id)', (q) => q.eq('restaurant_id', place))
    const places = new Map(restaurants.map((r) => [r.id, r]))
    return models.pairsWith({ itemIds, orders, menu }).map((m) => withPlace(m, places))
  }))

  router.get('/eta/:restaurantId', customer, handle(async (req) => {
    const { data: restaurant } = await db.from('restaurants').select('id, lat, lng, avg_prep_minutes').eq('id', req.params.restaurantId).maybeSingle()
    if (!restaurant) throw new AiError(404, 'Restaurant not found.')
    const [orders, { data: addresses }] = await Promise.all([
      recentOrders(60, 'accepted_at, ready_at', (q) => q.eq('restaurant_id', restaurant.id)),
      db.from('customer_addresses').select('lat, lng').eq('customer_id', req.user.id).order('is_default', { ascending: false }).limit(1),
    ])
    return models.estimateDelivery({ restaurant, orders, address: addresses?.[0] })
  }))

  router.post('/assistant', requireRole('customer', { perMinute: 10 }), handle(async (req) => {
    const message = clip(req.body?.message, 500).trim()
    if (!message) throw new AiError(400, 'Type a question first.')
    const history = (Array.isArray(req.body?.history) ? req.body.history : [])
      .slice(-4)
      .map((h) => `${h.from === 'me' ? 'Customer' : 'Assistant'}: ${clip(h.text, 300)}`)

    const [menu, restaurants, mine] = await Promise.all([
      fullMenu(),
      allRestaurants(),
      db.from('orders').select('status, placed_at, total, restaurant_id, order_items(item_name, quantity)').eq('customer_id', req.user.id).order('placed_at', { ascending: false }).limit(5),
    ])
    const places = new Map(restaurants.map((r) => [r.id, r]))

    // Meals for a group need quantities and sums, so rules work them out.
    const earlier = (Array.isArray(req.body?.history) ? req.body.history : [])
      .filter((h) => h.from === 'me')
      .slice(-10)
      .map((h) => clip(h.text, 300))
    const group = mealRequest(message, earlier)
    if (group) {
      const open = menu
        .filter((m) => m.is_available && places.get(m.restaurant_id)?.is_open)
        .map((m) => ({ ...withPlace(m, places), cuisine: (places.get(m.restaurant_id).cuisine_tags ?? []).join(' ') }))
      return { picks: [], ...planMeal(group, open) }
    }

    const candidates = menu
      .filter((m) => m.is_available && places.get(m.restaurant_id)?.is_open)
      .map((m) => {
        const place = places.get(m.restaurant_id)
        return { item: m, price: Number(m.price), isVeg: m.is_veg, text: `${m.name} ${place.name} ${(place.cuisine_tags ?? []).join(' ')}` }
      })
    // Send only the likely dishes: a shorter prompt is faster and cheaper.
    const asked = [...history, message].join(' ')
    const offered = models.shortlist({ question: asked, dishes: candidates }).map((c) => c.item)
    const dishes = offered
      .map((m, i) => {
        const place = places.get(m.restaurant_id)
        return `${i}|${m.name}|₹${m.price}|${m.is_veg ? 'veg' : 'non-veg'}|${place.name}|${(place.cuisine_tags ?? []).join('/')}`
      })
      .join('\n')
    const orders = (mine.data ?? [])
      .map((o) => `${o.status} | ${places.get(o.restaurant_id)?.name} | ₹${o.total} | ${(o.order_items ?? []).map((l) => `${l.quantity}x ${l.item_name}`).join(', ')} | ${o.placed_at}`)
      .join('\n')

    const answer = await generateJson({
      system:
        "You are the food helper inside the Tiffin delivery app. Reply briefly and warmly in the customer's language. " +
        'Suggest up to 4 dishes from the list, by their number, that fit the request (budget, diet, craving). ' +
        'Offer choices from 2 or 3 different restaurants, unless the customer asks for a particular cuisine, dish or restaurant. ' +
        'You can tell them the status of their recent orders. You cannot place, change or cancel orders or give refunds. ' +
        'Ingredients and allergens are not recorded, so never promise a dish is free of one. ' +
        'In the reply use plain text without markdown, write prices in rupees (₹) and never mention dish numbers or IDs.',
      input: `Open dishes (number|name|price|diet|restaurant|cuisine):\n${dishes}\n\nTheir recent orders:\n${orders || 'none'}\n\n${history.join('\n')}\nCustomer: ${message}`,
      schema: s.object({ reply: s.string, picks: s.array({ type: 'integer' }) }),
    })
    return {
      reply: answer.reply,
      picks: [...new Set(answer.picks ?? [])].map((i) => offered[i]).filter(Boolean).slice(0, 4).map((m) => withPlace(m, places)),
    }
  }))

  router.get('/restaurants/:id/review-summary', customer, handle(async (req) => {
    const { data: reviews } = await db
      .from('restaurant_ratings').select('rating, comment')
      .eq('restaurant_id', req.params.id).not('comment', 'is', null)
      .order('created_at', { ascending: false }).limit(30)
    const useful = (reviews ?? []).filter((r) => r.comment.trim().length > 2)
    if (useful.length < 3 || !enabled()) return { summary: null }
    return cached(`summary:${req.params.id}:${useful.length}`, 6 * 3600_000, () =>
      generateJson({
        system: 'Summarise what diners say about this restaurant in at most two plain sentences. Be fair: include a common complaint if there is one. Do not name people.',
        input: useful.map((r) => `${r.rating}/5: ${clip(r.comment, 200)}`).join('\n'),
        schema: s.object({ summary: s.string }),
      }))
  }))

  // ---------- Restaurant partners ----------

  router.post('/restaurant/describe', owner, handle(async (req) => {
    const { name, isVeg } = req.body ?? {}
    if (!clip(name, 100).trim()) throw new AiError(400, 'The dish needs a name.')
    return generateJson({
      system: 'Write one appetising menu description of at most 20 words. Describe only what the dish name implies; do not claim health benefits, origins or ingredients that may be absent.',
      input: `Dish: ${clip(name, 100)} (${isVeg ? 'vegetarian' : 'non-vegetarian'}). Cuisine: ${(req.restaurant.cuisine_tags ?? []).join(', ')}`,
      schema: s.object({ description: s.string }),
    })
  }))

  const dish = s.object({ name: s.string, price: s.number, isVeg: s.boolean, category: s.string, description: s.string })

  router.post('/restaurant/dish-photo', requireRole('restaurant', { perMinute: 10 }), handle(async (req) =>
    generateJson({
      system: 'Identify the food in this photo for a menu listing. If it is not food, return an empty name. Price is a typical Indian restaurant price in rupees. Keep the description under 20 words.',
      input: 'What dish is this?',
      image: imageFrom(req.body),
      schema: dish,
    })))

  router.post('/restaurant/menu-scan', requireRole('restaurant', { perMinute: 5 }), handle(async (req) =>
    scanMenu(imageFrom(req.body))))

  router.get('/restaurant/dish-image', requireRole('restaurant', { perMinute: 20 }), handle(async (req) => {
    const name = clip(req.query.name, 80).trim()
    if (!name) throw new AiError(400, 'Type the dish name first.')
    return (await findPhoto(name)) ?? { image: null, source: null }
  }))

  router.get('/restaurant/forecast', owner, handle(async (req) => {
    const orders = await recentOrders(70, 'status, placed_at, order_items(item_name, quantity)', (q) => q.eq('restaurant_id', req.restaurant.id))
    return models.forecast({ orders, offset: tz(req) })
  }))

  router.get('/restaurant/advice', requireRole('restaurant', { perMinute: 5 }), handle(async (req) => {
    const id = req.restaurant.id
    return cached(`advice:${id}`, 15 * 60_000, async () => {
      const [orders, { data: reviews }] = await Promise.all([
        recentOrders(30, 'status, subtotal, placed_at, rejection_reason, order_items(item_name, quantity)', (q) => q.eq('restaurant_id', id)),
        db.from('restaurant_ratings').select('rating, comment').eq('restaurant_id', id).order('created_at', { ascending: false }).limit(40),
      ])
      if (!orders.length) throw new AiError(409, 'Advice appears after your first orders.')
      const delivered = orders.filter((o) => o.status === 'DELIVERED')
      const sold = new Map()
      const hours = Array(24).fill(0)
      for (const o of orders) hours[new Date(Date.parse(o.placed_at) - tz(req) * 60_000).getUTCHours()] += 1
      for (const o of delivered) for (const l of o.order_items) sold.set(l.item_name, (sold.get(l.item_name) ?? 0) + l.quantity)
      return generateJson({
        system:
          'You advise a small restaurant owner in plain, direct language. From the last 30 days of data give one headline sentence, ' +
          'three concrete actions, and the main themes of praise and complaints from reviews (empty lists if none). Quote only numbers that appear in the data.',
        input: JSON.stringify({
          orders: orders.length,
          delivered: delivered.length,
          rejected: orders.filter((o) => o.status === 'RESTAURANT_REJECTED').length,
          cancelled: orders.filter((o) => o.status === 'CANCELLED').length,
          rejectionReasons: orders.map((o) => o.rejection_reason).filter(Boolean).slice(0, 10),
          foodSalesRupees: Math.round(delivered.reduce((sum, o) => sum + Number(o.subtotal), 0)),
          dishesSold: Object.fromEntries(sold),
          ordersByHour: Object.fromEntries(hours.map((n, h) => [h, n]).filter(([, n]) => n)),
          reviews: (reviews ?? []).map((r) => `${r.rating}/5 ${clip(r.comment, 200)}`),
        }),
        schema: s.object({ headline: s.string, actions: s.array(s.string), praise: s.array(s.string), complaints: s.array(s.string) }),
      })
    })
  }))

  // ---------- Delivery partners ----------

  router.get('/driver/insights', rider, handle(async (req) => {
    const [orders, restaurants, { data: payouts }] = await Promise.all([
      recentOrders(60, 'restaurant_id, placed_at'),
      allRestaurants(),
      db.from('driver_payouts').select('amount').eq('driver_id', req.user.id).limit(200),
    ])
    return models.driverInsights({ orders, restaurants, payouts: payouts ?? [], offset: tz(req) })
  }))

  router.post('/driver/note', rider, handle(async (req) => {
    const language = clip(req.body?.language, 30)
    const { data: order } = await db.from('orders').select('delivery_instructions').eq('id', req.body?.orderId).eq('driver_id', req.user.id).maybeSingle()
    if (!order?.delivery_instructions) throw new AiError(404, 'There is no note on this delivery.')
    return generateJson({
      system: 'Translate the delivery note into the requested language. Keep names, numbers and addresses unchanged.',
      input: `Language: ${language}\nNote: ${order.delivery_instructions}`,
      schema: s.object({ translation: s.string }),
    })
  }))

  return router
}

module.exports = { createAiRouter }
