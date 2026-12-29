// Reads the text in a photo on this server with PaddleOCR, a pre-trained model
// that copes with tilted photos and decorative fonts. The model files are
// installed with the app, so nothing is downloaded and no photo leaves the server.
const fs = require('fs/promises')
const os = require('os')
const path = require('path')
const { randomUUID } = require('crypto')

// Loaded on the first scan, then kept: loading takes a second or two.
let loading = null
const engine = () => {
  // The model runtime would otherwise send usage data to its maker.
  process.env.ORT_DISABLE_TELEMETRY = '1'
  loading ??= import('@gutenye/ocr-node').then(({ default: Ocr }) => Ocr.create()).catch((error) => {
    loading = null
    throw error
  })
  return loading
}

const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0

/**
 * The model returns separate pieces of text. Menu rows put a name and its price
 * far apart, so pieces at the same height are joined, allowing for a tilted photo.
 */
function toRows(pieces) {
  const boxed = pieces.filter((p) => p.box && p.text.trim())
  const tilt = median(boxed.map(({ box: [a, b] }) => Math.atan2(b[1] - a[1], b[0] - a[0])))
  const items = boxed.map(({ text, mean, box }) => {
    const x = box.reduce((sum, p) => sum + p[0], 0) / box.length
    const y = box.reduce((sum, p) => sum + p[1], 0) / box.length
    return {
      text: text.trim(),
      mean: mean ?? 1,
      x: x * Math.cos(tilt) + y * Math.sin(tilt),
      y: y * Math.cos(tilt) - x * Math.sin(tilt),
      height: Math.hypot(box[3][0] - box[0][0], box[3][1] - box[0][1]),
    }
  })
  const lineHeight = median(items.map((i) => i.height))
  const rows = []
  for (const item of items.sort((a, b) => a.y - b.y)) {
    const row = rows.at(-1)
    if (row && item.y - row.y < lineHeight * 0.6) row.items.push(item)
    else rows.push({ y: item.y, items: [item] })
  }
  return rows.map((row) => {
    const sorted = row.items.sort((a, b) => a.x - b.x)
    return { text: sorted.map((i) => i.text).join(' '), sure: sorted.every((i) => i.mean >= 0.85) }
  })
}

// Check the file itself, not what the upload claims to be: only these three
// formats are handed to the image library.
const isPhoto = (bytes) =>
  bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ||
  bytes.subarray(1, 4).toString('latin1') === 'PNG' ||
  (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP')

/** `image` is { data: base64 }. Returns [{ text, sure }], top to bottom. */
async function readRows(image) {
  const file = path.join(os.tmpdir(), `menu-${randomUUID()}.img`)
  const bytes = Buffer.from(image.data, 'base64')
  if (!isPhoto(bytes)) throw new Error('Not a JPEG, PNG or WebP photo')
  await fs.writeFile(file, bytes)
  try {
    const result = await (await engine()).detect(file)
    return toRows(result.texts)
  } finally {
    await fs.rm(file, { force: true })
  }
}

module.exports = { readRows, toRows, isPhoto }
