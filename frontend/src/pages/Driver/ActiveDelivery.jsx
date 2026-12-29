import DeliveryNote from './DeliveryNote'
import QuickMessages from './QuickMessages'
import { useEffect, useState } from 'react'
import { completeDelivery, getDriver, markPickedUp } from '../../lib/supabaseQueries'
import { OTP_LENGTH, isCompleteOtp, sanitizeOtp } from '../../lib/otp'
import { haversineKm } from '../../lib/restaurantDiscovery'
import { directionsUrl, hasArrived, rideMinutes } from '../../lib/tripEta'
import LiveMap from '../../shared/LiveMap'
import SlideToConfirm from './SlideToConfirm'
import { IconMapPin, IconPhone } from './icons'

const POSITION_POLL_MS = 1500
const card = 'rounded-xl border border-solid border-slate-200 bg-white p-4'

// The backend moves the partner along the route; follow that position.
function useOwnPosition(driverId) {
  const [position, setPosition] = useState(null)

  useEffect(() => {
    let active = true
    const refresh = async () => {
      const { data } = await getDriver(driverId)
      if (active && data?.current_lat != null) setPosition({ lat: data.current_lat, lng: data.current_lng })
    }
    refresh()
    const polling = setInterval(refresh, POSITION_POLL_MS)
    return () => {
      active = false
      clearInterval(polling)
    }
  }, [driverId])

  return position
}

export default function ActiveDelivery({ order, onUpdated, onDelivered }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [otp, setOtp] = useState('')
  const [packed, setPacked] = useState({})
  const position = useOwnPosition(order.driver_id)

  const pickedUp = order.status === 'PICKED_UP'
  const target = pickedUp ? order.address : order.restaurant
  const targetName = pickedUp ? (order.customer?.full_name ?? 'Customer') : (order.restaurant?.name ?? 'Restaurant')
  const arrived = position != null && hasArrived(position, target)
  const km = haversineKm(position, target)
  const earning = Number(order.delivery_fee) + Number(order.tip ?? 0)
  const directions = directionsUrl(target)

  const markers = [
    !pickedUp && { id: 'restaurant', ...order.restaurant, label: order.restaurant?.name },
    { id: 'address', ...order.address, label: 'Drop-off' },
    { id: 'driver', ...position, label: 'You' },
  ].filter((marker) => marker && marker.lat != null && marker.lng != null)

  const handlePickedUp = async () => {
    setBusy(true)
    setError('')
    const { error: updateError } = await markPickedUp(order.id)
    if (updateError) setError(updateError.message)
    else await onUpdated()
    setBusy(false)
  }

  const handleDelivered = async (e) => {
    e.preventDefault()
    if (!isCompleteOtp(otp)) return
    setBusy(true)
    setError('')
    const result = await completeDelivery(order.id, otp)
    setBusy(false)
    if (!result.ok) {
      setOtp('')
      setError(
        result.attempts_left != null
          ? `${result.reason} (${result.attempts_left} ${result.attempts_left === 1 ? 'try' : 'tries'} left)`
          : result.reason,
      )
      return
    }
    onDelivered({ earning, tip: Number(order.tip ?? 0) })
    onUpdated()
  }

  return (
    <div className="dp-trip">
      <LiveMap markers={markers} route={position && target?.lat != null ? [position, target] : []} fitKey={order.status} height="42svh" />

      <div className="dp-sheet">
        <div>
          <h2 className="m-0 text-2xl font-bold leading-tight text-slate-900">
            {arrived ? (pickedUp ? "You've reached the customer" : "You've reached the restaurant") : pickedUp ? 'Deliver the order' : 'Pick up the order'}
          </h2>
          <p className="m-0 mt-1 text-sm text-slate-500">
            {position && !arrived && km != null ? `${rideMinutes(position, target)} min, ${km.toFixed(1)} km away. ` : ''}
            You earn <strong className="text-emerald-700">₹{earning.toFixed(0)}</strong> on this order.
          </p>
        </div>

        <div className="flex gap-1.5" aria-label={pickedUp ? 'Step 2 of 2: delivery' : 'Step 1 of 2: pickup'}>
          <span className="h-1.5 flex-1 rounded-full bg-brand-600" />
          <span className={`h-1.5 flex-1 rounded-full ${pickedUp ? 'bg-brand-600' : 'bg-slate-200'}`} />
        </div>

        <div className={card}>
          <h3 className="m-0 text-lg font-bold text-slate-900">{targetName}</h3>
          <p className="m-0 mt-1 flex items-start gap-1.5 text-sm text-slate-600">
            <IconMapPin width={14} height={14} className="mt-0.5 shrink-0 text-slate-400" />
            <span>
              {pickedUp && order.address?.label ? <strong>{order.address.label}: </strong> : null}
              {[target?.address_line, target?.city].filter(Boolean).join(', ') || 'Address unavailable'}
            </span>
          </p>
          {pickedUp && order.delivery_instructions && (
            <DeliveryNote order={order} />
          )}
          <div className="mt-3 flex gap-2">
            {pickedUp && order.customer?.phone && (
              <a href={`tel:${order.customer.phone}`} className="flex flex-1 items-center justify-center gap-2 rounded-md border border-solid border-slate-200 py-2.5 text-sm font-bold text-slate-700 no-underline">
                <IconPhone width={15} height={15} /> Call
              </a>
            )}
            {directions && (
              <a href={directions} target="_blank" rel="noreferrer" className="flex flex-1 items-center justify-center gap-2 rounded-md border border-solid border-brand-600 py-2.5 text-sm font-bold text-brand-600 no-underline">
                <IconMapPin width={15} height={15} /> Directions
              </a>
            )}
          </div>
          {pickedUp && <QuickMessages orderId={order.id} />}
        </div>

        <div className={card}>
          <h3 className="m-0 text-sm font-bold text-slate-900">
            {pickedUp ? 'Items' : 'Check the items before you leave'}
            <span className="ml-2 font-medium text-slate-500">Order #{order.id.slice(0, 8)}</span>
          </h3>
          <ul className="m-0 mt-2 list-none divide-y divide-slate-100 p-0">
            {(order.items ?? []).map((item) => (
              <li key={item.id}>
                <label className="flex items-start gap-3 py-2 text-sm text-slate-700">
                  {!pickedUp && (
                    <input
                      type="checkbox"
                      className="mt-0.5 h-5 w-5 accent-brand-600"
                      checked={Boolean(packed[item.id])}
                      onChange={(e) => setPacked({ ...packed, [item.id]: e.target.checked })}
                    />
                  )}
                  <span>
                    {item.quantity} × {item.item_name}
                    {item.options?.length > 0 && <span className="block text-xs text-slate-500">{item.options.map((o) => o.name).join(', ')}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>

        {error && <p role="alert" className="m-0 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

        <div className="dp-action">
          {pickedUp ? (
            <form onSubmit={handleDelivered}>
              <label htmlFor="delivery-otp" className="text-sm font-bold text-slate-700">
                Ask the customer for their delivery code
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="delivery-otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={OTP_LENGTH}
                  placeholder="••••"
                  value={otp}
                  onChange={(e) => setOtp(sanitizeOtp(e.target.value))}
                  className="w-full min-w-0 rounded-md border border-solid border-slate-300 px-3 py-2.5 text-center text-2xl font-bold tracking-[0.5em] text-slate-900 focus:border-brand-600"
                />
                <button
                  type="submit"
                  disabled={busy || !isCompleteOtp(otp)}
                  className="shrink-0 rounded-md border-0 bg-brand-600 px-5 text-sm font-bold text-white disabled:opacity-50"
                >
                  {busy ? 'Checking…' : 'Deliver'}
                </button>
              </div>
            </form>
          ) : (
            <SlideToConfirm label="Swipe to confirm pickup" busy={busy} onConfirm={handlePickedUp} />
          )}
        </div>
      </div>
    </div>
  )
}
