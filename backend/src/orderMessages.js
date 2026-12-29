// Ready-made messages from the delivery partner to the customer. Only these can
// be sent. Kept in memory: they matter only while the delivery is on the way,
// and the backend runs as a single instance.
const MESSAGES = {
  on_way: 'I have picked up your order and I am on my way.',
  late: 'Your order is running a few minutes late. Sorry about that.',
  outside: 'I am outside with your order. Please keep your delivery code ready.',
}

const KEEP_MS = 6 * 60 * 60 * 1000
const REPEAT_MS = 30_000
const byOrder = new Map()

function addMessage(orderId, key, now = Date.now()) {
  if (!Object.hasOwn(MESSAGES, key)) return null
  for (const [id, list] of byOrder) if (now - list.at(-1).sentAt > KEEP_MS) byOrder.delete(id)
  const list = byOrder.get(orderId) ?? []
  // A double tap should not reach the customer twice.
  const last = list.at(-1)
  if (last?.key === key && now - last.sentAt < REPEAT_MS) return last
  const message = { key, text: MESSAGES[key], sentAt: now }
  byOrder.set(orderId, [...list, message].slice(-10))
  return message
}

const messagesFor = (orderId) => byOrder.get(orderId) ?? []

module.exports = { addMessage, messagesFor }
