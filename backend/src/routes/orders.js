const express = require('express')
const { supabaseAdmin } = require('../supabaseAdmin')
const { assignDriverForOrder } = require('../assignment')
const { startTrip, stopTrip } = require('../tracking')

function createOrdersRouter(io) {
  const router = express.Router()

  // Called by the restaurant dashboard right after it marks an order READY
  // (that status change itself is still written by the restaurant's own
  // Supabase session, so the ownership trigger sees a real auth.uid()).
  // This just kicks off the driver-matching engine for that order.
  router.post('/:id/ready', async (req, res) => {
    const result = await assignDriverForOrder(req.params.id, io)
    if (!result?.ok && !result?.retrying) {
      return res.status(500).json(result ?? { ok: false, reason: 'Driver dispatch failed.' })
    }
    res.status(result?.retrying ? 202 : 200).json(result ?? { ok: true })
  })

  router.post('/:id/pickup', async (req, res) => {
    const { driverId } = req.body
    const { data, error } = await supabaseAdmin
      .from('orders')
      .update({ status: 'PICKED_UP', picked_up_at: new Date().toISOString() })
      .eq('id', req.params.id)
      .eq('driver_id', driverId)
      .eq('status', 'DRIVER_ASSIGNED')
      .select()
      .maybeSingle()

    if (error || !data) {
      return res.status(409).json({ ok: false, reason: 'Order is not awaiting pickup by this driver.' })
    }

    io.to(`order:${data.id}`).emit('order:update', data)
    startTrip(data.id, io)
    res.json({ ok: true, order: data })
  })

  router.post('/:id/deliver', async (req, res) => {
    const { driverId, otp } = req.body

    // The customer's delivery code must match before the order can complete
    // (same rule as the complete_delivery() SQL function used by the driver app).
    const MAX_ATTEMPTS = 5
    const { data: otpRow } = await supabaseAdmin
      .from('order_delivery_otps')
      .select('otp, failed_attempts')
      .eq('order_id', req.params.id)
      .maybeSingle()

    if (!otpRow) {
      return res.status(409).json({ ok: false, reason: 'No delivery code exists for this order.' })
    }
    if (otpRow.failed_attempts >= MAX_ATTEMPTS) {
      return res.status(429).json({ ok: false, reason: 'Too many wrong codes. Contact support.' })
    }
    if (typeof otp !== 'string' || otp !== otpRow.otp) {
      await supabaseAdmin
        .from('order_delivery_otps')
        .update({ failed_attempts: otpRow.failed_attempts + 1 })
        .eq('order_id', req.params.id)
      return res.status(403).json({
        ok: false,
        reason: 'Incorrect delivery code.',
        attempts_left: MAX_ATTEMPTS - (otpRow.failed_attempts + 1),
      })
    }

    const { data, error } = await supabaseAdmin
      .from('orders')
      .update({ status: 'DELIVERED', delivered_at: new Date().toISOString() })
      .eq('id', req.params.id)
      .eq('driver_id', driverId)
      .eq('status', 'PICKED_UP')
      .select()
      .maybeSingle()

    if (error || !data) {
      return res.status(409).json({ ok: false, reason: 'Order is not out for delivery with this driver.' })
    }

    stopTrip(data.id)
    io.to(`order:${data.id}`).emit('order:update', data)

    // A DB trigger (0010/0011) normally creates this row already; upsert
    // keeps the backend a safe fallback without a duplicate-key error.
    await supabaseAdmin.from('driver_payouts').upsert(
      {
        driver_id: driverId,
        order_id: data.id,
        amount: Number(data.delivery_fee) + Number(data.tip ?? 0),
      },
      { onConflict: 'order_id', ignoreDuplicates: true },
    )

    res.json({ ok: true, order: data })
  })

  return router
}

module.exports = { createOrdersRouter }
