const { supabaseAdmin } = require('./supabaseAdmin')

// Simulated GPS: interpolates a driver's lat/lng along a straight line for
// the current leg of the trip (driver -> restaurant, then restaurant ->
// customer) and broadcasts it over Socket.IO. There's no real GPS device
// involved, so this is what "live tracking" means in this app.
const LEG_DURATION_MS = 60_000
const TICK_MS = 1500

// orderId -> setInterval handle
const activeTrips = new Map()
// orderId -> order status of the leg already started
const legs = new Map()

function stopTrip(orderId) {
  const interval = activeTrips.get(orderId)
  if (interval) {
    clearInterval(interval)
    activeTrips.delete(orderId)
  }
}

async function startTrip(orderId, io) {
  const { data: order } = await supabaseAdmin
    .from('orders')
    .select('id, status, driver_id, restaurant_id, delivery_address_id')
    .eq('id', orderId)
    .single()

  if (!order || !order.driver_id) return
  if (order.status !== 'DRIVER_ASSIGNED' && order.status !== 'PICKED_UP') return

  const [{ data: driver }, { data: restaurant }, { data: address }] = await Promise.all([
    supabaseAdmin.from('drivers').select('current_lat, current_lng').eq('id', order.driver_id).single(),
    supabaseAdmin.from('restaurants').select('lat, lng').eq('id', order.restaurant_id).single(),
    supabaseAdmin.from('customer_addresses').select('lat, lng').eq('id', order.delivery_address_id).single(),
  ])

  // Checked here, with no await before the timer starts, so concurrent calls
  // can't start the same leg twice.
  if (!restaurant || !address || legs.get(orderId) === order.status) return
  legs.set(orderId, order.status)
  stopTrip(orderId)

  const start =
    order.status === 'DRIVER_ASSIGNED'
      ? { lat: driver?.current_lat ?? restaurant.lat, lng: driver?.current_lng ?? restaurant.lng }
      : { lat: restaurant.lat, lng: restaurant.lng }
  const end = order.status === 'DRIVER_ASSIGNED' ? { lat: restaurant.lat, lng: restaurant.lng } : { lat: address.lat, lng: address.lng }

  const steps = Math.round(LEG_DURATION_MS / TICK_MS)
  let step = 0

  const interval = setInterval(async () => {
    step += 1
    const t = Math.min(step / steps, 1)
    const lat = start.lat + (end.lat - start.lat) * t
    const lng = start.lng + (end.lng - start.lng) * t

    await supabaseAdmin
      .from('drivers')
      .update({ current_lat: lat, current_lng: lng, last_location_at: new Date().toISOString() })
      .eq('id', order.driver_id)

    io.to(`order:${orderId}`).emit('driver:location', { orderId, lat, lng, leg: order.status })
  }, TICK_MS)

  activeTrips.set(orderId, interval)
}

// Drivers accept, pick up and deliver by writing to Supabase directly, so the
// backend finds out by reading the orders. Called from the dispatch loop.
async function syncTrips(io) {
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select('id, status')
    .in('status', ['DRIVER_ASSIGNED', 'PICKED_UP'])
    .not('driver_id', 'is', null)
  if (error) {
    console.error('[tracking] failed to load active orders', error)
    return
  }

  const active = new Set(data.map((order) => order.id))
  for (const orderId of legs.keys()) {
    if (active.has(orderId)) continue
    stopTrip(orderId)
    legs.delete(orderId)
  }
  for (const order of data) {
    if (legs.get(order.id) !== order.status) await startTrip(order.id, io)
  }
}

module.exports = { startTrip, stopTrip, syncTrips }
