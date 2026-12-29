const test = require('node:test')
const assert = require('node:assert')

process.env.SUPABASE_URL ||= 'http://127.0.0.1:9'
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test'
const { payDelay } = require('../src/payouts')

test('a payout is paid five seconds after it was created', () => {
  const created = '2026-12-29T10:00:00.000Z'
  const at = Date.parse(created)
  assert.strictEqual(payDelay(created, at), 5000)
  assert.strictEqual(payDelay(created, at + 3000), 2000)
  assert.strictEqual(payDelay(created, at + 60_000), 0)
})
