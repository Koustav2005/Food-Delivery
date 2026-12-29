// A small local model that turns raw OCR text from a menu into a list of dishes.
// It has two parts: spelling correction against a dish vocabulary, and a Naive
// Bayes classifier, trained below, that tells dish names from other lines.

const VOCABULARY = `aloo anda appam baingan baked barbecue bhaji bhatura bhindi bhurji biryani bonda bread brownie bun burger butter
chaat chai chana chapati cheese chettinad chicken chilli chinese chocolate chole chop chowmein coffee coke cold combo corn crab crispy curd curry cutlet
dahi dal dessert dhokla dosa dry dum egg falooda fish fried fries fry garlic gobi gosht gravy grilled gulab halwa handi hakka honey hot hyderabadi
ice idli jamun jalebi jeera juice kabab kadai kaju kashmiri kathi kebab keema kesar khichdi kheer kofta kolhapuri korma kulcha kulfi
lababdar lassi lemon lime lollipop maggi makhani malai manchow manchurian mango masala matar matka meal methi momos mughlai murgh mushroom mutton
naan noodles omelette onion paan palak paneer paratha pasta pav peas pepper pizza plain poha pongal prawns pulao punjabi puri
raita rajma rasgulla rasmalai rice roast rogan josh roll roti salad sambar samosa sandwich schezwan seekh shahi shake sizzler soda soup soya spring steamed stuffed sweet
tadka tandoori tawa tea toast bhara hara chaap shorba pakora nihari thali thukpa tikka tofu uttapam vada veg vegetable water wrap makhanwala`.split(/\s+/)
const KNOWN = new Set(VOCABULARY)

/** Edit distance, counting two swapped letters as one mistake. */
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  d[0] = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

/** The vocabulary word this was probably meant to be; unknown words are kept. */
function correctWord(word) {
  const lower = word.toLowerCase()
  if (lower.length < 4 || KNOWN.has(lower)) return word
  const allowed = lower.length >= 8 ? 2 : 1
  const near = VOCABULARY.map((v) => [v, distance(lower, v)]).filter(([, n]) => n <= allowed).sort((a, b) => a[1] - b[1])
  // Two equally likely words means we cannot tell, so leave it alone.
  if (!near.length || near[1]?.[1] === near[0][1]) return word
  return near[0][0]
}

const DISHES = 'paneer tikka|chicken biryani|butter naan|masala dosa|dal makhani|veg fried rice|mutton rogan josh|gulab jamun|sweet lassi|cold coffee|hakka noodles|gobi manchurian|fish curry|egg roll|aloo paratha|tomato soup|margherita pizza|chocolate brownie|french fries|idli sambar|prawn masala|kadai mushroom|jeera rice|green salad|mango shake'.split('|')
const OTHER = 'spice route kitchen|the food court|family restaurant|our menu|starters|main course|beverages|all prices inclusive of taxes|gst extra as applicable|phone|call us for home delivery|mg road bangalore|opening hours daily|thank you visit again|follow us on instagram|free delivery above|www example com|chefs special offer today|since 1998|pure veg hotel|shop number first floor|near bus stand|terms and conditions|service charge|order online'.split('|')

const features = (line) => line.toLowerCase().split(/[^a-z]+/).filter(Boolean).flatMap((word) => {
  const padded = `^${word}$`
  return [word, ...Array.from({ length: Math.max(0, padded.length - 2) }, (_, i) => padded.slice(i, i + 3))]
})

function train(lines) {
  const counts = new Map()
  let total = 0
  for (const feature of lines.flatMap(features)) {
    counts.set(feature, (counts.get(feature) ?? 0) + 1)
    total += 1
  }
  return (feature) => Math.log(((counts.get(feature) ?? 0) + 0.3) / (total + 0.3 * 2000))
}
const asDish = train(DISHES.concat(VOCABULARY))
const asOther = train(OTHER)

const looksLikeDish = (line) => features(line).reduce((sum, f) => sum + asDish(f) - asOther(f), 0) > 0

const HEADING = /^(veg |non[- ]?veg )?(starters?|appetizers?|mains?( course)?|breads?|rotis?|rice( and biryani)?|biryanis?|desserts?|sweets|beverages|drinks|soups?|salads?|snacks|chinese|tandoor|south indian|north indian|combos?|thalis?)$/i
const NOTICE = /\b(gst|tax(es)?|phone|mobile|contact|www|http|timings?|hours|address|road|floor|delivery|thank|since)\b|@|\d{6,}/i
// Dishes whose names end in a number.
const NUMBERED = /\b(chicken|paneer|gobi|mushroom|prawns?|fish|babycorn)$/i

/** Splits one OCR line into { name, price, extraPrice } entries (two columns give two). */
function entries(line) {
  const tokens = line.replace(/[.·•…_|:=~]{2,}|[–—]/g, ' ').replace(/\/-/g, ' ').split(/\s+/).filter(Boolean)
  const found = []
  let name = []
  tokens.forEach((token, i) => {
    // The rupee sign is often read as another symbol, so drop non-digits around a price.
    const digits = token.match(/^[^A-Za-z0-9]*(?:rs\.?|inr)?[^A-Za-z0-9]*(\d{2,4})[^A-Za-z0-9]*$/i)?.[1]
    // "65" is often read as "6s" in names such as Chicken 65.
    if (/^6[sS]$/.test(token) && NUMBERED.test(name.join(' '))) {
      name.push('65')
      return
    }
    if (!digits) {
      const word = token.replace(/[^A-Za-z0-9&()'-]/g, '')
      if (/[A-Za-z0-9&]/.test(word)) name.push(word)
      return
    }
    if (['65', '555'].includes(digits) && NUMBERED.test(name.join(' '))) name.push(digits)
    else if (name.length) {
      found.push({ name: name.join(' '), price: Number(digits), extraPrice: false })
      name = []
    } else if (found.length && i > 0) found[found.length - 1].extraPrice = true
  })
  if (name.length) found.push({ name: name.join(' '), price: 0, extraPrice: false })
  return found
}

const title = (word) => (/^\d/.test(word) ? word : word[0].toUpperCase() + word.slice(1).toLowerCase())

/** Raw OCR text to [{ name, price, category, issues }]. */
function cleanMenu(text, unsure = new Set()) {
  const dishes = []
  const seen = new Set()
  let category = ''
  for (const line of text.split('\n')) {
    for (const entry of entries(line)) {
      const read = entry.name.replace(/^[^A-Za-z]+|[^A-Za-z0-9)]+$/g, '')
      // Stray marks come out as very short fragments.
      if (read.replace(/[^A-Za-z]/g, '').length < 3) continue
      const fixed = read.split(' ').map((w) => title(correctWord(w))).join(' ')
      if (!entry.price && HEADING.test(fixed)) {
        category = fixed
        continue
      }
      if (NOTICE.test(read) || (!entry.price && !looksLikeDish(fixed))) continue
      if (seen.has(fixed.toLowerCase())) continue
      seen.add(fixed.toLowerCase())

      const issues = []
      if (unsure.has(line)) issues.push('Hard to read, please check the name')
      if (fixed.toLowerCase() !== read.toLowerCase()) issues.push(`Read as “${read}”, changed to “${fixed}”`)
      if (!entry.price) issues.push('No price read')
      if (entry.extraPrice) issues.push('More than one price printed; using the first')
      dishes.push({ name: fixed, price: entry.price, category, issues })
    }
  }
  // A misread rupee sign can add a leading digit, which makes a price stand out.
  const prices = dishes.map((d) => d.price).filter(Boolean).sort((a, b) => a - b)
  const median = prices[Math.floor(prices.length / 2)]
  for (const dish of dishes) if (dish.price > median * 5) dish.issues.push('Price looks unusually high')
  return dishes.slice(0, 60)
}

module.exports = { cleanMenu, correctWord, looksLikeDish }
