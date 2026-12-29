const test = require('node:test')
const assert = require('node:assert')
const { addMessage, messagesFor } = require('../src/orderMessages')

test('only ready-made messages are stored, and a double tap counts once', () => {
  assert.strictEqual(addMessage('a', 'anything else', 1000), null)
  assert.strictEqual(addMessage('a', 'toString', 1000), null)
  addMessage('a', 'late', 1000)
  addMessage('a', 'late', 5000)
  addMessage('a', 'outside', 6000)
  assert.deepStrictEqual(messagesFor('a').map((m) => m.key), ['late', 'outside'])
  assert.deepStrictEqual(messagesFor('b'), [])
})
