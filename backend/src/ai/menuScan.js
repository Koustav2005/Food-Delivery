const { AiError } = require('./llm')
const { readRows } = require('./ocr')
const { cleanMenu } = require('./menuModel')
const { vegOrNot } = require('./vegRules')
const { lookUp } = require('./dishPhotos')

/**
 * Menu photo to dish cards, all on this server: OCR reads the text, a local
 * model cleans it, rules mark veg or non-veg, and each dish is looked up on the
 * web. Returns three lists in the same order: dishes, urls and descriptions.
 */
async function scanMenu(image) {
  const rows = await readRows(image).catch((error) => {
    console.error('[ai] Could not read the photo:', String(error))
    return []
  })
  const unsure = new Set(rows.filter((r) => !r.sure).map((r) => r.text))
  const dishes = cleanMenu(rows.map((r) => r.text).join('\n'), unsure).map((dish) => {
    const { isVeg, question } = vegOrNot(dish.name)
    return { ...dish, isVeg, question }
  })
  if (!dishes.length) throw new AiError(422, 'No dishes could be read. Try a sharper, straight-on photo.')
  const found = await lookUp(dishes)
  return { dishes, urls: found.map((f) => f.photo), descriptions: found.map((f) => f.description) }
}

module.exports = { scanMenu }
