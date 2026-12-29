const express = require('express')
const { supabaseAdmin } = require('../supabaseAdmin')
const { requireRole } = require('../ai/guard')
const { addMessage, messagesFor } = require('../orderMessages')

// The order, only if it belongs to the signed-in user.
async function ownOrder(req, column) {
  const { data } = await supabaseAdmin.from('orders').select('id, status').eq('id', req.params.id).eq(column, req.user.id).limit(1)
  return data?.[0]
}

function createMessagesRouter(io) {
  const router = express.Router()

  router.post('/:id/messages', requireRole('driver', { perMinute: 10 }), async (req, res) => {
    const order = await ownOrder(req, 'driver_id')
    if (!order) return res.status(404).json({ reason: 'This is not your delivery.' })
    if (order.status !== 'PICKED_UP') return res.status(409).json({ reason: 'You can message the customer after pickup.' })
    const message = addMessage(order.id, req.body?.key)
    if (!message) return res.status(400).json({ reason: 'Unknown message.' })
    // Only a nudge: the customer's page then fetches the text as a signed-in user.
    io.to(`order:${order.id}`).emit('order:message', { orderId: order.id })
    return res.json(message)
  })

  router.get('/:id/messages', requireRole('customer', { perMinute: 60 }), async (req, res) => {
    const order = await ownOrder(req, 'customer_id')
    if (!order) return res.status(404).json({ reason: 'Order not found.' })
    return res.json(messagesFor(order.id))
  })

  return router
}

module.exports = { createMessagesRouter }
