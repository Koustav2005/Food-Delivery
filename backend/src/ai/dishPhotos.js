// Finds a representative photo for a dish name on Wikipedia and Wikimedia
// Commons, then Openverse. All are free and need no key.
const AGENT = 'TiffinMenuImport/1.0'
const FOOD = /dish|food|cuisine|curry|bread|snack|dessert|sweet|drink|beverage|rice|soup|sauce|salad|gravy|cheese|chicken|meat|fish|vegetable|lentil|noodle|dumpling|pancake|pizza|burger|sandwich|fried|grilled|kebab|tea|coffee|juice/i
const FILLER = /\b(veg|non[- ]?veg|special|spl|half|full|plain|regular|large|small|house|chef'?s)\b|\(.*?\)|\d+\s*(pcs?|pieces?)\b/gi

const simplify = (name) => name.replace(FILLER, ' ').replace(/\s+/g, ' ').trim() || name
const words = (text) => text.toLowerCase().match(/[a-z]{3,}/g) ?? []

// A title must name the main word of the dish, usually the last one: a "Hakka
// cuisine" picture is not a photo of Hakka Noodles.
function names(title, dish) {
  const main = words(dish).at(-1)?.replace(/s$/, '')
  return Boolean(main) && words(title).some((word) => word.startsWith(main))
}

async function query(host, params) {
  const url = `https://${host}/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', ...params })}`
  // Wikimedia sometimes answers "too busy"; a second try usually works.
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const response = await fetch(url, { headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(5000) })
    const body = response.ok ? await response.json() : null
    if (body && !body.error) return Object.values(body.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    await new Promise((resolve) => setTimeout(resolve, 700 * attempt))
  }
  return []
}

const search = (host, gsrsearch, params) => query(host, { generator: 'search', gsrlimit: '5', gsrsearch, ...params })

const usable = (url) => /^https:\/\/[a-z]+\.wikimedia\.org\/[^?]+\.(jpe?g|png|webp)/i.test(url ?? '')
const ARTICLE = { prop: 'pageimages|description', piprop: 'thumbnail', pithumbsize: '500' }

/** The first Openverse photo titled like the dish, licensed for commercial use. */
async function fromOpenverse(terms, dish) {
  const url = `https://api.openverse.org/v1/images/?${new URLSearchParams({ q: terms, license_type: 'commercial', mature: 'false', page_size: '5' })}`
  const response = await fetch(url, { headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(5000) })
  if (!response.ok) return null
  const found = (await response.json()).results?.find((r) => r.url?.startsWith('https://') && names(r.title ?? '', dish))
  return found ? { image: found.url, source: found.foreign_landing_url } : null
}

async function searchWikimedia(name) {
  const dish = simplify(name)
  // The article must be about this dish and about food, not just any result.
  const about = (p) => usable(p.thumbnail?.source) && names(p.title, dish) && FOOD.test(p.description ?? '')
  const fromArticle = (p) => p && { image: p.thumbnail.source, source: `https://en.wikipedia.org/?curid=${p.pageid}` }
  const fromCommons = async (terms) => {
    const files = await search('commons.wikimedia.org', terms, { gsrnamespace: '6', prop: 'imageinfo', iiprop: 'url', iiurlwidth: '500' })
    const file = files.find((p) => usable(p.imageinfo?.[0]?.thumburl) && names(p.title, dish))
    return file && { image: file.imageinfo[0].thumburl, source: file.imageinfo[0].descriptionurl }
  }
  try {
    // "Veg Biryani" must not get the general (often meat) biryani picture.
    if (/\bveg\b/i.test(name.replace(/non[- ]?veg/i, ''))) {
      // Never the general article here: only searches that ask for vegetables.
      return (await fromCommons(`vegetable ${dish}`)) ?? null
    }
    // An article with exactly this name is the best match, and cheaper than a search.
    const exact = await query('en.wikipedia.org', { titles: dish[0].toUpperCase() + dish.slice(1).toLowerCase(), redirects: '1', ...ARTICLE })
    const found = fromArticle(exact.find(about)) ?? fromArticle((await search('en.wikipedia.org', dish, ARTICLE)).find(about))
    if (found) return found

    const file = await fromCommons(`${dish} food`)
    if (file) return file
  } catch {
    // A dish without a photo is fine.
  }
  return null
}

// Links already found, so a repeat search is instant and survives busy servers.
const found = new Map()

/** { image, source } of the first suitable photo for these words, or null. */
async function findPhoto(name) {
  const key = name.trim().toLowerCase()
  if (found.has(key)) return found.get(key)
  const dish = simplify(name)
  const veg = /\bveg\b/i.test(name.replace(/non[- ]?veg/i, ''))
  const photo = (await searchWikimedia(name)) ?? (await fromOpenverse(veg ? `vegetable ${dish}` : dish, dish).catch(() => null))
  if (photo) {
    found.set(key, photo)
    if (found.size > 500) found.delete(found.keys().next().value)
  }
  return photo
}

const MEAT_WORDS = /\b(meat|chicken|mutton|lamb|fish|beef|pork|prawns?|egg)\b/i

/** One sentence about the dish from its Wikipedia article, or ''. */
async function describe(name, isVeg) {
  const dish = simplify(name)
  const params = { prop: 'description|extracts', exintro: '1', explaintext: '1', exsentences: '1' }
  const about = (p) => p.extract && names(p.title, dish) && FOOD.test(p.description ?? '')
  try {
    const exact = await query('en.wikipedia.org', { titles: dish[0].toUpperCase() + dish.slice(1).toLowerCase(), redirects: '1', ...params })
    const page = exact.find(about) ?? (await search('en.wikipedia.org', dish, { ...params, exlimit: '5' })).find(about)
    const text = page?.extract.replace(/\s*\([^()]*\)/g, '').trim().slice(0, 200) ?? ''
    // A general article may describe the meat version of a veg dish.
    return isVeg && MEAT_WORDS.test(text) ? '' : text
  } catch {
    return ''
  }
}

/** Looks each dish up, a couple at a time, within an overall time limit. */
async function lookUp(dishes, budget = 20_000) {
  const result = dishes.map(() => ({ photo: null, description: '' }))
  const started = Date.now()
  let next = 0
  const worker = async () => {
    while (next < dishes.length && Date.now() - started < budget) {
      const index = next
      next += 1
      const { name, isVeg } = dishes[index]
      result[index].photo = await findPhoto(name)
      result[index].description = await describe(name, isVeg)
    }
  }
  await Promise.all([worker(), worker()])
  return result
}

module.exports = { findPhoto, lookUp, describe, simplify, names }
