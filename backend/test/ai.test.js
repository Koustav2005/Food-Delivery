const test = require('node:test')
const assert = require('node:assert')
const { shortlist, recommend, pairsWith, estimateDelivery, forecast, driverInsights } = require('../src/ai/models')
const { allow } = require('../src/ai/guard')

const menu = [
  { id: 'a', restaurant_id: 'r1', is_veg: true, is_available: true },
  { id: 'b', restaurant_id: 'r1', is_veg: false, is_available: true },
  { id: 'c', restaurant_id: 'r2', is_veg: true, is_available: true },
]
const order = (customer_id, ids, extra = {}) => ({
  customer_id,
  order_items: ids.map((id) => ({ menu_item_id: id, item_name: id, quantity: 1 })),
  ...extra,
})

test('recommendations respect a vegetarian habit', () => {
  const orders = [order('me', ['a']), order('me', ['a']), order('me', ['a']), order('x', ['b', 'b', 'c'])]
  const ids = recommend({ customerId: 'me', orders, menu }).map((r) => r.item.id)
  assert.deepStrictEqual(ids, ['a', 'c'])
})

test('pairs are dishes bought together and not already in the cart', () => {
  const found = pairsWith({ itemIds: ['a'], orders: [order('x', ['a', 'b']), order('y', ['c'])], menu })
  assert.deepStrictEqual(found.map((m) => m.id), ['b'])
})

test('delivery estimate falls back to the stated prep time', () => {
  const restaurant = { lat: 12.97, lng: 77.59, avg_prep_minutes: 20 }
  const guess = estimateDelivery({ restaurant, orders: [], address: restaurant })
  assert.deepStrictEqual(guess, { low: 21, high: 31, basedOnHistory: false })
})

test('forecast averages the same weekday', () => {
  const now = Date.parse('2026-06-15T12:00:00Z') // Monday
  const orders = [7, 14].map((back) => order('x', ['a'], { placed_at: new Date(now - (back - 1) * 86_400_000).toISOString(), status: 'DELIVERED' }))
  const { days } = forecast({ orders, now })
  assert.strictEqual(days[0].weekday, 'Tuesday')
  assert.strictEqual(days[0].orders, 1)
  assert.deepStrictEqual(days[0].dishes, [{ name: 'a', quantity: 1 }])
  assert.strictEqual(days[1].orders, 0)
})

test('driver insights find busy windows in local time', () => {
  const orders = [{ restaurant_id: 'r1', placed_at: '2026-06-15T13:30:00Z' }]
  const data = driverInsights({ orders, restaurants: [{ id: 'r1', name: 'A' }], payouts: [{ amount: 40 }, { amount: 60 }], now: Date.parse('2026-06-15T06:00:00Z'), offset: -330 })
  assert.strictEqual(data.hours[19], 1)
  assert.strictEqual(data.perTrip, 50)
})

test('shortlist honours budget and veg, then matches words', () => {
  const dish = (text, price, isVeg) => ({ text, price, isVeg })
  const dishes = [dish('Naan', 40, true), dish('Paneer Tikka', 220, true), dish('Chicken Tikka', 200, false), dish('Paneer Feast', 600, true)]
  const found = shortlist({ question: 'veg paneer under 300', dishes, limit: 2 }).map((d) => d.text)
  assert.deepStrictEqual(found, ['Paneer Tikka', 'Naan'])
})

test('rate limit counts per minute', () => {
  assert.strictEqual(allow('k', 1, 1000), true)
  assert.strictEqual(allow('k', 1, 2000), false)
  assert.strictEqual(allow('k', 1, 70_000), true)
})

test('model answers are checked against the schema', () => {
  const { parse, s } = require('../src/ai/llm')
  const schema = s.object({ reply: s.string, picks: s.array(s.number) })
  assert.deepStrictEqual(parse('```json\n{"reply":"hi","picks":[1]}\n```', schema), { reply: 'hi', picks: [1] })
  assert.throws(() => parse('{"reply":"hi"}', schema))
  assert.throws(() => parse('Sorry, I cannot.', schema))
  const picks = s.object({ picks: s.array({ type: 'integer' }) })
  assert.deepStrictEqual(parse('{"picks":[0,2]}', picks), { picks: [0, 2] })
  assert.throws(() => parse('{"picks":[1.5]}', picks))
})

test('only free models are ever requested', () => {
  const { models } = require('../src/ai/llm')
  process.env.OPENROUTER_MODEL = 'vendor/paid-model'
  assert.deepStrictEqual(models(), ['openrouter/free'])
  process.env.OPENROUTER_MODEL = 'vendor/paid-model, vendor/small:free'
  assert.deepStrictEqual(models(), ['vendor/small:free'])
  delete process.env.OPENROUTER_MODEL
  assert.deepStrictEqual(models(), ['openrouter/free'])
})

test('rules mark veg and non-veg, and ask when unsure', () => {
  const { vegOrNot } = require('../src/ai/vegRules')
  const veg = (name) => vegOrNot(name).isVeg
  assert.ok(veg('Paneer Tikka') === true && veg('Dal Makhani') === true && veg('Eggless Brownie') === true)
  assert.ok(veg('Chicken Dosa') === false && veg('Murgh Makhani') === false && veg('Egg Curry') === false)
  assert.ok(veg('Soya Chicken') === null && veg('Hyderabadi Biryani') === null)
})

test('the local model cleans OCR text into dishes', () => {
  const { cleanMenu } = require('../src/ai/menuModel')
  const dishes = cleanMenu('Spice Route Kitchen\nStarters\nPanner Tikka ...... ¥220\nChicken 65 ¥260\nPhone 9876543210\nVeg Biryani 180  Butter Naan 45\nGST extra')
  assert.deepStrictEqual(dishes.map((d) => [d.name, d.price]), [['Paneer Tikka', 220], ['Chicken 65', 260], ['Veg Biryani', 180], ['Butter Naan', 45]])
  assert.strictEqual(dishes[0].category, 'Starters')
  assert.match(dishes[0].issues[0], /Panner/)
})

test('a photo must be titled with the main word of the dish', () => {
  const { names } = require('../src/ai/dishPhotos')
  assert.ok(names('Vegetable noodle stir fry', 'Hakka Noodles') && names('Punjabi style Dal Makhani.jpg', 'Dal Makhani'))
  assert.ok(!names('Hakka cuisine', 'Hakka Noodles'))
})

test('text pieces are joined into menu rows, even when the photo is tilted', () => {
  const { toRows } = require('../src/ai/ocr')
  // A box 100 wide and 20 tall, on a line that drops 1 pixel in 10.
  const piece = (text, x, y, mean = 0.99) => ({ text, mean, box: [[x, y + x / 10], [x + 100, y + x / 10 + 10], [x + 98, y + x / 10 + 30], [x - 2, y + x / 10 + 20]] })
  const rows = toRows([piece('240', 400, 100), piece('Veg Kolhapuri', 0, 100), piece('Dal', 0, 160, 0.5)])
  assert.deepStrictEqual(rows, [{ text: 'Veg Kolhapuri 240', sure: true }, { text: 'Dal', sure: false }])
})

test('Chicken 65 survives being read as 6s', () => {
  const { cleanMenu } = require('../src/ai/menuModel')
  assert.deepStrictEqual(cleanMenu('Chicken 6s .... 260').map((d) => [d.name, d.price]), [['Chicken 65', 260]])
})

test('only real photos reach the image library', () => {
  const { isPhoto } = require('../src/ai/ocr')
  assert.ok(isPhoto(Buffer.from([0xff, 0xd8, 0xff, 0xe0])) && !isPhoto(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')))
})

const punjabi = (name, price, isVeg = true) => ({ id: name, name, price, isVeg, restaurantId: 'r1', restaurant: 'New Mast Punjabi', cuisine: 'Punjabi' })
const MENU = [punjabi('Kadai Paneer', 250), punjabi('Dal Makhani', 220), punjabi('Paneer Butter Masala', 240), punjabi('Butter Naan', 45), punjabi('Jeera Rice', 130), punjabi('Butter Chicken', 320, false)]

test('a group meal has enough mains and bread, within budget', () => {
  const { mealRequest, planMeal } = require('../src/ai/mealPlanner')
  const request = mealRequest('i want to order for 4 people, something veg and punjabi under 800')
  assert.deepStrictEqual([request.people, request.budget, request.diet, request.cuisine], [4, 800, 'veg', 'punjabi'])
  const [{ picks }] = planMeal(request, MENU).options
  const count = (kind) => picks.filter(kind).reduce((n, p) => n + p.quantity, 0)
  assert.strictEqual(count((p) => /Paneer|Dal/.test(p.name)), 2)
  // Each person: two breads, or a half share of a rice plate.
  assert.ok(count((p) => p.name === 'Butter Naan') / 2 + count((p) => p.name === 'Jeera Rice') * 2 >= 4)
  assert.ok(picks.reduce((sum, p) => sum + p.quantity * p.price, 0) <= 800)
  assert.ok(picks.every((p) => p.isVeg))
})

test('follow-ups change the meal, and an impossible budget is said plainly', () => {
  const { mealRequest, planMeal } = require('../src/ai/mealPlanner')
  const follow = mealRequest('no dal please', ['veg food for 4 people under 800'])
  assert.ok(!planMeal(follow, MENU).options[0].picks.some((p) => p.name === 'Dal Makhani'))
  assert.match(planMeal(mealRequest('dinner for 4 people under 300'), MENU).reply, /over/)
  assert.strictEqual(mealRequest('something spicy'), null)
  assert.strictEqual(mealRequest('where is my order?', ['food for 4 people']), null)
})

test('group meals come from up to three restaurants, unless a kind is named', () => {
  const { mealRequest, planMeal } = require('../src/ai/mealPlanner')
  const at = (id, restaurant, cuisine) => MENU.map((d) => ({ ...d, id: id + d.id, restaurantId: id, restaurant, cuisine }))
  const all = [...MENU, ...at('r2', 'Udupi Grand', 'South Indian'), ...at('r3', 'Wok House', 'Chinese'), ...at('r4', 'Spice Hut', 'Mughlai')]
  const names = (message) => planMeal(mealRequest(message), all).options.map((o) => o.restaurant)
  assert.strictEqual(new Set(names('veg food for 4 people')).size, 3)
  assert.deepStrictEqual(names('chinese for 4 people'), ['Wok House'])
  assert.deepStrictEqual(names('food for 4 people from udupi grand'), ['Udupi Grand'])
})

test('asking for something different stays with the planner and changes the meal', () => {
  const { mealRequest, planMeal } = require('../src/ai/mealPlanner')
  const first = 'veg punjabi for 5 people under 1300'
  const wider = [...MENU, punjabi('Chole Masala', 200)]
  const mains = (request) => planMeal(request, wider).options[0].picks.filter((p) => p.name !== 'Butter Naan' && p.name !== 'Jeera Rice').map((p) => p.name).sort().join()
  for (const followUp of ['any other options?', 'show me something different', 'I don\'t like these']) {
    const again = mealRequest(followUp, [first])
    assert.ok(again, followUp)
    assert.notStrictEqual(mains(again), mains(mealRequest(first)), followUp)
  }
  assert.match(planMeal(mealRequest('any other options?', [first]), MENU).reply, /no other combinations/)
})
