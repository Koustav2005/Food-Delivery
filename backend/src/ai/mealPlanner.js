// Works out a meal for a group: what to order and how many of each, from one
// restaurant, within the budget. Plain rules, because language models are poor
// at portions and sums. A gravy dish serves two, a rice plate counts for two
// people in place of bread, and each person gets two breads (1½ if money is tight).

const KINDS = [
  ['drink', /\b(lassi|chai|tea|coffee|juice|shake|soda|water|coke|pepsi|drink|buttermilk|chaas|mojito)\b/i],
  ['dessert', /\b(jamun|jalebi|kheer|halwa|kulfi|ice ?cream|brownie|rasgulla|rasmalai|falooda|cake)\b/i],
  // A meal on its own: one for each person.
  ['single', /\b(biryani|thali|combo|bhature|dosa|idli|noodles|pasta|pizza|burger)\b/i],
  ['bread', /\b(naan|roti|paratha|kulcha|chapati|phulka|puri|bhatura)\b/i],
  ['rice', /\b(rice|pulao|pulav|khichdi)\b/i],
  ['starter', /^(?!.*\b(masala|curry|gravy|makhani)\b).*\b(tikka|kabab|kebab|65|manchurian|pakora|fries|soup|salad|raita|roll|starter)\b/i],
  ['main', /\b(paneer|dal|daal|masala|curry|makhani|kofta|korma|kolhapuri|chole|rajma|gravy|sabzi|kadai|handi|rogan|chicken|mutton|fish|egg|aloo|gobi|mushroom|palak|saag)\b/i],
]
const kindOf = (name) => KINDS.find(([, pattern]) => pattern.test(name))?.[0] ?? null

const NUMBERS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 }
const CUISINES = ['punjabi', 'south indian', 'north indian', 'chinese', 'italian', 'mughlai', 'hyderabadi', 'bengali']

/** What one message asks for; only the things it mentions. */
function parse(message) {
  const text = message.toLowerCase().replace(/\b(two|three|four|five|six|seven|eight|nine|ten|twelve)\b/g, (word) => NUMBERS[word])
  const found = {}
  const people =
    text.match(/\b(\d{1,2})\s*(?:people|persons?|ppl|pax|members?|friends|adults|guests|of us)\b/) ??
    text.match(/\b(?:family of|group of|we are)\s+(\d{1,2})\b/) ??
    text.match(/\bfor\s+(\d{1,2})\b(?!\s*(?:min|rs|rupees|₹|\d))/)
  if (people && Number(people[1]) > 0) found.people = Math.min(Number(people[1]), 30)
  const budget =
    text.match(/(?:under|below|less than|within|up ?to|budget(?: of| is)?|max(?:imum)?|₹|\brs\.?)\s*(?:₹|rs\.?)?\s*(\d{2,5})/) ??
    text.match(/\b(\d{2,5})\s*(?:rupees|rs\b|bucks|₹|budget)/)
  if (budget) found.budget = Number(budget[1])
  if (/\bnon[- ]?veg/.test(text) || /\b(chicken|mutton)\b/.test(text.replace(/\b(no|without|avoid)\s+\w+/g, ''))) found.diet = 'nonveg'
  else if (/\bveg(etarian)?\b/.test(text)) found.diet = 'veg'
  const avoid = [...text.matchAll(/\b(?:no|without|avoid)\s+([a-z]{3,})/g)].map((m) => m[1])
  if (avoid.length) found.avoid = avoid
  if (/\b(dessert|sweets?)\b(?! lassi)/.test(text)) found.dessert = true
  if (/\b(drinks?|beverages?|lassi)\b/.test(text)) found.drink = true
  if (/\bstarters?\b/.test(text)) found.starter = true
  const cuisine = CUISINES.find((c) => text.includes(c))
  if (cuisine) found.cuisine = cuisine
  const dish = text.replace(/\b(no|without|avoid)\s+\w+/g, '').match(/\b(biryani|thali|dosa|pizza|burger|noodles|paneer|chicken|mutton|fish|dal)\b/)
  if (dish) found.dish = dish[1]
  if (/\b(another|others?|different|else|alternatives?|options?|change|swap|something new|don'?t like|not (this|these))\b/.test(text)) found.other = true
  if (/\b(cheaper|less expensive|reduce)\b/.test(text)) found.cheapest = true
  return found
}

/** The request built up over the chat, or null if this is not about a group meal. */
function mealRequest(message, earlier = []) {
  const latest = parse(message)
  const before = earlier.map(parse).reduce((all, one) => ({ ...all, ...one, avoid: [...(all.avoid ?? []), ...(one.avoid ?? [])] }), {})
  const changes = Object.keys(latest).length > 0 || /\b(rice|naan|roti)\b/i.test(message)
  if (!latest.people && !(before.people && changes)) return null
  const said = [...earlier, message].join(' ').toLowerCase()
  // Each time something else is asked for, move on to the next choice.
  const variation = [...earlier, message].map(parse).filter((one) => one.other && !one.people).length
  return { ...before, ...latest, said, variation, avoid: [...(before.avoid ?? []), ...(latest.avoid ?? [])] }
}

const cost = (lines) => lines.reduce((sum, l) => sum + l.quantity * l.dish.price, 0)
const cheapest = (dishes) => [...dishes].sort((a, b) => a.price - b.price)[0]

/** Shares `count` portions over the chosen dishes, e.g. 3 over two dishes is 2 and 1. */
const share = (dishes, count) => dishes.map((dish, i) => ({ dish, quantity: Math.ceil((count - i) / dishes.length) })).filter((l) => l.quantity > 0)

function combinations(list, size) {
  if (size === 0) return [[]]
  return list.flatMap((item, i) => combinations(list.slice(i + 1), size - 1).map((rest) => [item, ...rest]))
}

/** Every sensible meal one restaurant can serve. tier 2 is full, 1 is lighter. */
function mealsFrom(dishes, request) {
  const n = request.people
  const of = (kind) => dishes.filter((d) => kindOf(d.name) === kind)
  const [mains, breads, rices, singles] = [of('main'), of('bread'), of('rice'), of('single')]
  const extras = []
  for (const [wanted, kind, count] of [[request.starter, 'starter', Math.ceil(n / 3)], [request.dessert, 'dessert', n], [request.drink, 'drink', n]]) {
    if (wanted && of(kind).length) extras.push({ dish: cheapest(of(kind)), quantity: count })
  }
  const meals = []
  const add = (lines, tier, breadEach) => {
    if (request.diet === 'nonveg' && !lines.some((l) => !l.dish.isVeg)) return
    meals.push({ lines: [...lines, ...extras], tier, breadEach, total: cost([...lines, ...extras]) })
  }

  const gravies = Math.max(1, Math.ceil(n / 2))
  if (mains.length && (breads.length || rices.length)) {
    const size = Math.min(gravies, mains.length, 4)
    // Keep the search small: the cheapest dishes, plus the non-veg ones.
    const pool = [...new Set([...[...mains].sort((a, b) => a.price - b.price).slice(0, 10), ...mains.filter((d) => !d.isVeg).slice(0, 4)])]
    for (const choice of combinations(pool, size)) {
      for (let plates = 0; plates <= (rices.length ? Math.floor(n / 2) : 0); plates += 1) {
        for (const [tier, each] of [[2, 2], [1, 1.5]]) {
          const count = Math.ceil(each * Math.max(0, n - plates * 2))
          if (count && !breads.length) continue
          const lines = share(choice, gravies)
          if (plates) lines.push({ dish: cheapest(rices), quantity: plates })
          if (count) lines.push({ dish: cheapest(breads), quantity: count })
          add(lines, tier, count ? each : 0)
        }
      }
    }
  }
  if (singles.length) {
    const sorted = [...singles].sort((a, b) => a.price - b.price).slice(0, 4)
    for (const size of [1, 2, 3].filter((k) => k <= Math.min(n, sorted.length))) {
      for (const choice of combinations(sorted, size)) add(share(choice, n), 2, 0)
    }
  }
  return meals
}

/**
 * `dishes` are { id, name, price, isVeg, restaurantId, restaurant, cuisine, ... }
 * from open restaurants. Returns { reply, options }: up to three meals, each
 * from a different restaurant, with a quantity on every dish.
 */
function planMeal(request, dishes) {
  const avoid = request.avoid ?? []
  const allowed = dishes.filter((d) =>
    (request.diet !== 'veg' || d.isVeg) && !avoid.some((word) => d.name.toLowerCase().includes(word)))
  const matches = (d) => request.cuisine && `${d.restaurant} ${d.cuisine} ${d.name}`.toLowerCase().includes(request.cuisine)
  const places = [...new Set(allowed.map((d) => d.restaurantId))].map((id) => {
    const menu = allowed.filter((d) => d.restaurantId === id)
    return { name: menu[0].restaurant, liked: menu.some(matches), meals: mealsFrom(menu, request) }
  })
  const who = `${request.people} ${request.people === 1 ? 'person' : 'people'}`

  // A named restaurant, cuisine or dish narrows the choice, when it can be met.
  const narrow = (list, keep) => (list.some(keep) ? list.filter(keep) : list)
  let choices = places.filter((p) => p.meals.length)
  if (!choices.length) {
    return { reply: `I couldn’t put together a full meal for ${who} from one open restaurant with those choices. Try removing a filter.`, options: [] }
  }
  choices = narrow(choices, (p) => request.said?.includes(p.name.toLowerCase()))
  choices = narrow(choices, (p) => p.liked)
  const hasDish = (meal) => meal.lines.some((l) => l.dish.name.toLowerCase().includes(request.dish))
  if (request.dish) {
    choices = narrow(choices.map((p) => ({ ...p, meals: narrow(p.meals, hasDish) })), (p) => p.meals.some(hasDish))
  }

  // Each restaurant's best meal: a full one first, then the best use of the
  // money. With no budget, or when asked for cheaper, the lowest total wins.
  const rank = (a, b) => b.tier - a.tier || (request.budget && !request.cheapest ? b.total - a.total : a.total - b.total)
  const within = (meal) => !request.budget || meal.total <= request.budget
  // One entry for each different set of main dishes, best first.
  const distinct = (meals) => {
    const seen = new Map()
    for (const meal of [...meals].sort(rank)) {
      const key = meal.lines.filter((l) => ['main', 'single'].includes(kindOf(l.dish.name))).map((l) => l.dish.name).sort().join()
      if (!seen.has(key)) seen.set(key, meal)
    }
    return [...seen.values()]
  }
  const turn = request.variation ?? 0
  const ranked = choices.map((p) => distinct(p.meals.filter(within))).filter((list) => list.length)
  const unchanged = turn > 0 && ranked.every((list) => list.length === 1)
  let best = ranked.map((list) => list[turn % list.length]).sort(rank).slice(0, 3)
  const over = !best.length
  if (over) best = [choices.flatMap((p) => p.meals).sort((a, b) => a.total - b.total)[0]]

  const notes = []
  if (over) notes.push(`Nothing feeds ${who} within ₹${request.budget}. This is the cheapest I found, ₹${best[0].total - request.budget} over.`)
  else notes.push(best.length > 1 ? `${best.length} meals for ${who}${request.budget ? `, each within ₹${request.budget}` : ''}. Pick one.` : `A meal for ${who}${request.budget ? ` within ₹${request.budget}` : ''}.`)
  if (request.cuisine && !choices.some((p) => p.liked)) notes.push(`I found no ${request.cuisine} meal that works, so these are other kitchens.`)
  if (unchanged) notes.push('There are no other combinations with these choices, so try changing the budget or cuisine.')
  notes.push('Delivery and other charges are extra.')

  return {
    reply: notes.join(' '),
    options: best.map((meal) => ({
      restaurant: meal.lines[0].dish.restaurant,
      total: meal.total,
      note: meal.tier === 1 ? '1½ breads each to stay in budget' : '',
      picks: meal.lines.map(({ dish, quantity }) => {
        const { cuisine, ...rest } = dish
        return { ...rest, quantity }
      }),
    })),
  }
}

module.exports = { mealRequest, planMeal, kindOf }
