const { supabaseAdmin } = require('./supabaseAdmin')
const { startTrip, syncTrips } = require('./tracking')

const OFFER_TIMEOUT_MS = 30_000
const SWEEP_INTERVAL_MS = 5_000
// The driver app pings every 5s while open. The window is generous because
// browsers slow timers down in background tabs.
const HEARTBEAT_WINDOW_MS = 120_000

// Distance dominates, but rating/workload/vehicle fit can flip a close call.
// Weights sum to 1; each sub-score is normalized to [0, 1].
const WEIGHTS = { distance: 0.45, rating: 0.2, workload: 0.15, vehicle: 0.2 }

function vehicleScore(vehicleType, distanceKm) {
  if (distanceKm <= 2) return 1
  if (distanceKm <= 5) return vehicleType === 'Bicycle' ? 0.6 : 1
  return vehicleType === 'Bicycle' ? 0.2 : 1
}

function scoreCandidate(candidate) {
  // A restaurant may not have a pin yet; keep dispatch usable with a normal
  // city-trip fallback instead of crashing while formatting a null distance.
  const distanceKm = Number.isFinite(Number(candidate.distance_km)) ? Number(candidate.distance_km) : 3
  const distanceScore = 1 / (1 + distanceKm)
  const ratingScore = Math.min(candidate.avg_rating, 5) / 5
  const workloadScore = 1 - candidate.active_orders / 2
  const vScore = vehicleScore(candidate.vehicle_type, distanceKm)

  return (
    WEIGHTS.distance * distanceScore +
    WEIGHTS.rating * ratingScore +
    WEIGHTS.workload * workloadScore +
    WEIGHTS.vehicle * vScore
  )
}

// Who gets the next offer for an order. A rejection is final. Otherwise drivers
// not yet tried go first (best score wins), then whoever was tried longest ago,
// so every eligible driver gets a turn.
function pickDriver(candidates, offerRows) {
  const history = new Map(offerRows.map((row) => [row.driver_id, row]))
  const lastOffered = (c) => Date.parse(history.get(c.driver_id)?.offered_at ?? 0) || 0

  return candidates
    .filter((c) => history.get(c.driver_id)?.status !== 'REJECTED')
    .map((c) => ({ ...c, score: scoreCandidate(c) }))
    .sort((a, b) => lastOffered(a) - lastOffered(b) || b.score - a.score)[0]
}

// is_online stays true when a driver just closes the app, so also require a
// recent location ping.
async function filterConnected(candidates) {
  const { data, error } = await supabaseAdmin
    .from('drivers')
    .select('id')
    .in('id', candidates.map((c) => c.driver_id))
    .gte('last_location_at', new Date(Date.now() - HEARTBEAT_WINDOW_MS).toISOString())
  if (error) console.error('[assignment] failed to check driver heartbeats', error)
  const connected = new Set((data ?? []).map((row) => row.id))
  return candidates.filter((c) => connected.has(c.driver_id))
}

// Dispatches run one at a time. Otherwise the /ready request and the sweep
// could offer one order to two drivers, or two orders to the same driver.
let dispatchQueue = Promise.resolve()

function assignDriverForOrder(orderId, io) {
  const run = dispatchQueue.then(() => dispatchOrder(orderId, io))
  dispatchQueue = run.catch((error) => console.error(`[assignment] dispatch failed for order ${orderId}`, error))
  return run
}

async function dispatchOrder(orderId, io) {
  const { data: order, error: orderError } = await supabaseAdmin
    .from('orders')
    .select('id, status, restaurant_id')
    .eq('id', orderId)
    .single()

  if (orderError || !order) {
    console.error(`[assignment] order ${orderId} not found`, orderError)
    return { ok: false, reason: orderError?.message || 'Order not found.' }
  }
  // READY is the only state this engine acts on.
  if (order.status !== 'READY') return { ok: false, reason: `Order is ${order.status}, not READY.` }

  const { data: existingOffer } = await supabaseAdmin
    .from('order_assignment_offers')
    .select('id, driver_id')
    .eq('order_id', orderId)
    .eq('status', 'OFFERED')
    .maybeSingle()
  if (existingOffer) {
    return { ok: true, existing: true, offerId: existingOffer.id, driverId: existingOffer.driver_id }
  }

  const { data: candidates, error: rpcError } = await supabaseAdmin.rpc(
    'find_candidate_drivers',
    { p_restaurant_id: order.restaurant_id },
  )

  if (rpcError) {
    console.error(`[assignment] find_candidate_drivers failed for order ${orderId}`, rpcError)
    return { ok: false, reason: rpcError.message || 'Could not find online drivers.' }
  }

  const { data: offerRows, error: historyError } = await supabaseAdmin
    .from('order_assignment_offers')
    .select('driver_id, status, offered_at')
    .eq('order_id', orderId)
  if (historyError) return { ok: false, reason: historyError.message }

  // The driver portal intentionally shows one active delivery at a time.
  // Keep dispatch eligibility consistent with that UI instead of sending a
  // second offer that would be hidden behind the current delivery.
  const { data: pendingOffers } = await supabaseAdmin
    .from('order_assignment_offers')
    .select('driver_id')
    .eq('status', 'OFFERED')
  const pendingDriverIds = new Set((pendingOffers ?? []).map((offer) => offer.driver_id))
  const availableCandidates = (candidates ?? []).filter(
    (candidate) => Number(candidate.active_orders ?? 0) === 0 && !pendingDriverIds.has(candidate.driver_id),
  )
  const best = pickDriver(await filterConnected(availableCandidates), offerRows ?? [])

  if (!best) {
    // The order stays READY, so the next sweep tries again.
    return { ok: false, retrying: true, reason: 'No eligible online drivers are available yet.' }
  }

  // A row for this (order, driver) pair may already exist from an earlier
  // EXPIRED attempt — the table's unique constraint means that has to be an
  // upsert, reopening the same row as freshly OFFERED, not a fresh insert.
  const { data: offer, error: offerError } = await supabaseAdmin
    .from('order_assignment_offers')
    .upsert(
      { order_id: orderId, driver_id: best.driver_id, status: 'OFFERED', offered_at: new Date().toISOString(), responded_at: null },
      { onConflict: 'order_id,driver_id' },
    )
    .select()
    .single()

  if (offerError) {
    console.error(`[assignment] failed to create offer for order ${orderId}`, offerError)
    return { ok: false, reason: offerError.message || 'Could not create a driver offer.' }
  }

  console.log(
    `[assignment] offered order ${orderId} to driver ${best.driver_id} ` +
    `(score=${best.score.toFixed(3)}, distance=${Number(best.distance_km ?? 3).toFixed(2)}km)`,
  )

  io.to(`driver:${best.driver_id}`).emit('offer:new', {
    offerId: offer.id,
    orderId,
    distanceKm: best.distance_km,
    expiresInMs: OFFER_TIMEOUT_MS,
  })
  return { ok: true, offerId: offer.id, driverId: best.driver_id }
}

// Expiry is read from the database instead of per-offer timers, so it also
// covers offers made before a restart and offers created by the restaurant
// dashboard's fallback (which the backend never hears about).
async function expireStaleOffers(io) {
  const now = Date.now()
  const { data, error } = await supabaseAdmin
    .from('order_assignment_offers')
    .update({ status: 'EXPIRED', responded_at: new Date(now).toISOString() })
    .eq('status', 'OFFERED')
    .lt('offered_at', new Date(now - OFFER_TIMEOUT_MS).toISOString())
    .select('id, order_id, driver_id')

  if (error) {
    console.error('[assignment] failed to expire stale offers', error)
    return
  }
  for (const offer of data ?? []) {
    io.to(`driver:${offer.driver_id}`).emit('offer:expired', { offerId: offer.id, orderId: offer.order_id })
  }
}

async function respondToOffer(offerId, driverId, action, io) {
  const nextStatus = action === 'accept' ? 'ACCEPTED' : 'REJECTED'

  const { data: offer, error } = await supabaseAdmin
    .from('order_assignment_offers')
    .update({ status: nextStatus, responded_at: new Date().toISOString() })
    .eq('id', offerId)
    .eq('driver_id', driverId)
    .eq('status', 'OFFERED')
    .select()
    .maybeSingle()

  if (error || !offer) {
    return { ok: false, reason: 'Offer is no longer available (expired or already answered).' }
  }

  if (action === 'reject') {
    assignDriverForOrder(offer.order_id, io)
    return { ok: true }
  }

  const { data: updatedOrder, error: orderError } = await supabaseAdmin
    .from('orders')
    .update({ driver_id: driverId, status: 'DRIVER_ASSIGNED' })
    .eq('id', offer.order_id)
    .eq('status', 'READY')
    .select()
    .maybeSingle()

  if (orderError || !updatedOrder) {
    // Someone else got there first (shouldn't happen given the offer
    // model, but don't leave the offer stuck as ACCEPTED if it does).
    await supabaseAdmin.from('order_assignment_offers').update({ status: 'EXPIRED' }).eq('id', offerId)
    return { ok: false, reason: 'Order is no longer awaiting a driver.' }
  }

  io.to(`order:${offer.order_id}`).emit('order:update', updatedOrder)
  startTrip(offer.order_id, io)

  return { ok: true, order: updatedOrder }
}

async function sweep(io) {
  await syncTrips(io)
  await expireStaleOffers(io)

  const { data: waiting, error } = await supabaseAdmin
    .from('orders')
    .select('id')
    .eq('status', 'READY')
    .order('ready_at', { ascending: true })
  if (error) {
    console.error('[assignment] failed to load READY orders', error)
    return
  }
  for (const order of waiting ?? []) {
    await assignDriverForOrder(order.id, io)
  }
}

// Every few seconds: expire unanswered offers, then offer any order still
// waiting at READY. All state lives in the database, so restarts lose nothing.
function startDispatchLoop(io) {
  const tick = async () => {
    try {
      await sweep(io)
    } catch (error) {
      console.error('[assignment] sweep failed', error)
    }
    setTimeout(tick, SWEEP_INTERVAL_MS)
  }
  tick()
}

module.exports = { assignDriverForOrder, respondToOffer, startDispatchLoop, pickDriver }
