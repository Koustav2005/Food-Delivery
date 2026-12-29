import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../../utils/supabase'
import { socket } from '../../realtime/socket'
import RiderMessages from './RiderMessages'
import ArrivedSheet from './ArrivedSheet'
import LiveMap from '../../shared/LiveMap'
import { STATUS_LABELS, isTerminal } from '../../shared/orderStatus'
import { deliveryEta, hasArrived } from '../../lib/tripEta'
import './OrderTracking.css'

const ORDER_POLL_MS = 4000
const RIDER_POLL_MS = 2000
const ON_ROAD = ['DRIVER_ASSIGNED', 'PICKED_UP']

// The four stages a customer cares about. `from` is the first status in each.
const STAGES = [
  { from: ['PLACED'], title: 'Order placed', time: 'placed_at' },
  { from: ['RESTAURANT_ACCEPTED', 'PREPARING', 'READY', 'DRIVER_ASSIGNED'], title: 'Preparing your food', time: 'preparing_at' },
  { from: ['PICKED_UP'], title: 'On the way to you', time: 'picked_up_at' },
  { from: ['DELIVERED'], title: 'Delivered', time: 'delivered_at' },
]

const clock = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '')

function headline(status, riderHere) {
  if (status === 'PLACED') return 'Waiting for the restaurant to accept'
  if (status === 'RESTAURANT_ACCEPTED' || status === 'PREPARING') return 'Your food is being prepared'
  if (status === 'READY') return 'Food is ready, finding a delivery partner'
  if (status === 'DRIVER_ASSIGNED') return riderHere ? 'Your delivery partner is at the restaurant' : 'Delivery partner is heading to the restaurant'
  if (status === 'PICKED_UP') return riderHere ? 'Your delivery partner is at your door' : 'Your order is on the way'
  return STATUS_LABELS[status]
}

export default function OrderTracking() {
  const { id } = useParams()
  const [order, setOrder] = useState(null)
  const [restaurant, setRestaurant] = useState(null)
  const [address, setAddress] = useState(null)
  const [items, setItems] = useState([])
  const [rider, setRider] = useState(null)
  const [position, setPosition] = useState(null)
  const [otp, setOtp] = useState(null)
  const [loading, setLoading] = useState(true)
  const [now, setNow] = useState(() => Date.now())

  const load = useCallback(async () => {
    const { data } = await supabase.from('orders').select('*').eq('id', id).single()
    setNow(Date.now())
    if (!data) {
      setLoading(false)
      return
    }
    setOrder(data)

    const [{ data: r }, { data: a }, { data: o }, { data: i }] = await Promise.all([
      supabase.from('restaurants').select('name, address_line, city, lat, lng, avg_prep_minutes').eq('id', data.restaurant_id).single(),
      supabase.from('customer_addresses').select('label, address_line, city, lat, lng').eq('id', data.delivery_address_id).single(),
      supabase.from('order_delivery_otps').select('otp').eq('order_id', data.id).maybeSingle(),
      supabase.from('order_items').select('id, item_name, quantity').eq('order_id', data.id),
    ])
    setOtp(o?.otp ?? null)
    setRestaurant(r)
    setAddress(a)
    setItems(i ?? [])
    setLoading(false)
  }, [id])

  useEffect(() => {
    const first = async () => {
      await load()
    }
    first()

    const channel = supabase
      .channel(`order-track-${id}-${Date.now()}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` }, load)
      .subscribe()
    const polling = setInterval(load, ORDER_POLL_MS)

    // Rejoin on every connect: the server forgets rooms after a restart.
    const join = () => socket.emit('join:order', id)
    join()
    const onLocation = (payload) => {
      if (payload.orderId === id) setPosition({ lat: payload.lat, lng: payload.lng })
    }
    socket.on('connect', join)
    socket.on('order:update', load)
    socket.on('driver:location', onLocation)

    return () => {
      supabase.removeChannel(channel)
      clearInterval(polling)
      socket.emit('leave:order', id)
      socket.off('connect', join)
      socket.off('order:update', load)
      socket.off('driver:location', onLocation)
    }
  }, [id, load])

  const onRoad = ON_ROAD.includes(order?.status)

  useEffect(() => {
    if (!onRoad) return undefined
    let active = true
    const refresh = async () => {
      const { data } = await supabase.rpc('get_order_rider', { p_order_id: id })
      const row = data?.[0]
      if (!active || !row) return
      setRider(row)
      if (row.lat != null) setPosition({ lat: row.lat, lng: row.lng })
    }
    refresh()
    const polling = setInterval(refresh, RIDER_POLL_MS)
    return () => {
      active = false
      clearInterval(polling)
    }
  }, [id, onRoad])

  if (loading) return <p className="cd-empty">Loading order…</p>
  if (!order) return <p className="cd-empty">Order not found.</p>

  const { status } = order
  const failed = status === 'RESTAURANT_REJECTED' || status === 'CANCELLED'
  const delivered = status === 'DELIVERED'
  const riderPosition = onRoad ? position : null
  const destination = status === 'PICKED_UP' ? address : restaurant
  const riderHere = riderPosition != null && hasArrived(riderPosition, destination)
  const eta = deliveryEta({ status, placedAt: order.placed_at, prepMinutes: restaurant?.avg_prep_minutes, rider: riderPosition, restaurant, address, now })
  const stageIndex = STAGES.findIndex((stage) => stage.from.includes(status))

  const markers = [
    restaurant && { id: 'restaurant', lat: restaurant.lat, lng: restaurant.lng, label: restaurant.name },
    address && { id: 'address', lat: address.lat, lng: address.lng, label: 'Your address' },
    riderPosition && { id: 'driver', ...riderPosition, label: rider?.full_name ?? 'Delivery partner' },
  ].filter(Boolean)
  const route = riderPosition && destination ? [riderPosition, destination] : []

  return (
    <div className="ot-page">
      <Link to="/orders" className="cd-back-link">
        ← Order history
      </Link>

      {delivered && <ArrivedSheet key={order.id} order={order} restaurantName={restaurant?.name} />}

      <header className={`ot-banner ${failed ? 'ot-banner-failed' : ''}`} aria-live="polite">
        <p>{restaurant?.name}</p>
        <h1>
          {failed ? STATUS_LABELS[status] : delivered ? 'Order delivered' : eta === 0 ? 'Arriving now' : `Arriving in ${eta} min`}
        </h1>
        <p>
          {failed
            ? order.rejection_reason
              ? `Reason: ${order.rejection_reason}`
              : 'This order will not be delivered.'
            : delivered
              ? `Delivered at ${clock(order.delivered_at)}. Enjoy your meal.`
              : headline(status, riderHere)}
        </p>
      </header>

      <div className="ot-columns">
        {!failed && !delivered && markers.length > 0 && (
          <div className="ot-map">
            <LiveMap markers={markers} route={route} fitKey={status} height="100%" />
          </div>
        )}

        <div className="ot-details">
          {onRoad && (
            <section className="cd-card ot-rider">
              <span className="ot-avatar" aria-hidden="true">{rider?.full_name?.trim()?.[0]?.toUpperCase() ?? '?'}</span>
              <div>
                <h2>{rider?.full_name ?? 'Your delivery partner'}</h2>
                <p>{rider?.vehicle_type ? `Delivering by ${rider.vehicle_type.toLowerCase()}` : 'Delivery partner'}</p>
              </div>
              {rider?.phone && <a className="ot-call" href={`tel:${rider.phone}`}>Call</a>}
            </section>
          )}

          {onRoad && <RiderMessages orderId={id} name={rider?.full_name} />}

          {otp && onRoad && (
            <section className="cd-card ot-otp">
              <div>
                <h2>Delivery code</h2>
                <p>Share it only when your food arrives.</p>
              </div>
              <strong aria-label={`Delivery code ${otp.split('').join(' ')}`}>{otp}</strong>
            </section>
          )}

          {!failed && (
            <ol className="cd-card ot-timeline">
              {STAGES.map((stage, i) => (
                <li key={stage.title} className={i < stageIndex || delivered ? 'done' : i === stageIndex ? 'current' : ''} aria-current={i === stageIndex ? 'step' : undefined}>
                  <span>{stage.title}</span>
                  <time>{i <= stageIndex ? clock(order[stage.time]) : ''}</time>
                </li>
              ))}
            </ol>
          )}

          <section className="cd-card ot-summary">
            <h2>{restaurant?.name}</h2>
            <ul>
              {items.map((item) => (
                <li key={item.id}>{item.quantity} × {item.item_name}</li>
              ))}
            </ul>
            <p className="ot-total"><span>Total</span><strong>₹{order.total}</strong></p>
            <p className="cd-hint">
              Delivering to {[address?.label, address?.address_line, address?.city].filter(Boolean).join(', ')}
            </p>
          </section>

          {delivered && isTerminal(status) && (
            <Link to="/orders" className="cd-btn cd-btn-primary">
              Rate your order
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
