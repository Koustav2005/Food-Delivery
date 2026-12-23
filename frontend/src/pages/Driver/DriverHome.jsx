import { useEffect, useRef, useState } from 'react'
import {
  getActiveOrder,
  getOpenSession,
  getPendingOffer,
  goOffline,
  goOnline,
  subscribeToDriverOrders,
  subscribeToOffers,
  updateDriverLocation,
} from '../../lib/supabaseQueries'
import IncomingOffer from './IncomingOffer'
import ActiveDelivery from './ActiveDelivery'
import { IconBell, IconPackage } from './icons'

// Bengaluru city-centre fallback for the mock GPS walk when the driver has
// no last-known position yet.
const DEFAULT_LAT = 12.9716
const DEFAULT_LNG = 77.5946
const LOCATION_PING_MS = 5000

export default function DriverHome({ driver, onDriverChange }) {
  const [sessionId, setSessionId] = useState(null)
  const [toggling, setToggling] = useState(false)
  const [toggleError, setToggleError] = useState('')

  const [activeOrder, setActiveOrder] = useState(null)
  const [pendingOffer, setPendingOffer] = useState(null)
  const [loading, setLoading] = useState(true)

  const positionRef = useRef({ lat: driver.current_lat ?? DEFAULT_LAT, lng: driver.current_lng ?? DEFAULT_LNG })

  const isOnline = driver.is_online
  const visibleOffer = isOnline && !activeOrder ? pendingOffer : null

  // Active order: tracked regardless of online status, so an in-progress
  // delivery is never hidden if the driver toggles offline mid-run.
  const refreshActiveOrder = async () => {
    const { data } = await getActiveOrder(driver.id)
    setActiveOrder(data ?? null)
  }

  useEffect(() => {
    let active = true

    const load = async () => {
      const [{ data: session }] = await Promise.all([getOpenSession(driver.id)])
      if (!active) return
      setSessionId(session?.id ?? null)
      await refreshActiveOrder()
      if (active) setLoading(false)
    }
    load()

    const unsubscribe = subscribeToDriverOrders(driver.id, refreshActiveOrder)
    return () => {
      active = false
      unsubscribe()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driver.id])

  // Offers: only relevant while online and with no delivery already running.
  useEffect(() => {
    if (!isOnline || activeOrder) return undefined

    let active = true
    const refreshOffer = async () => {
      const { data } = await getPendingOffer(driver.id)
      if (active) setPendingOffer(data ?? null)
    }
    refreshOffer()

    const unsubscribe = subscribeToOffers(driver.id, refreshOffer)
    return () => {
      active = false
      unsubscribe()
    }
  }, [isOnline, activeOrder, driver.id])

  // Mock geolocation: while online, drift the driver's position a little
  // and push it up so the dispatch/customer side sees live movement.
  useEffect(() => {
    if (!isOnline) return undefined

    const ping = () => {
      const next = {
        lat: positionRef.current.lat + (Math.random() - 0.5) * 0.002,
        lng: positionRef.current.lng + (Math.random() - 0.5) * 0.002,
      }
      positionRef.current = next
      updateDriverLocation(driver.id, next.lat, next.lng)
    }
    ping()
    const interval = setInterval(ping, LOCATION_PING_MS)
    return () => clearInterval(interval)
  }, [isOnline, driver.id])

  const handleToggleOnline = async () => {
    setToggling(true)
    setToggleError('')

    if (isOnline) {
      const { error } = await goOffline(driver.id, sessionId)
      setToggling(false)
      if (error) {
        setToggleError(error.message)
        return
      }
      setSessionId(null)
      onDriverChange({ ...driver, is_online: false })
      return
    }

    const { data: session, error } = await goOnline(driver.id)
    setToggling(false)
    if (error) {
      setToggleError(error.message)
      return
    }
    setSessionId(session.id)
    onDriverChange({ ...driver, is_online: true })
  }

  return (
    <div className="dp-rise-in flex flex-col gap-4 pt-4">
      <div className="dp-home-intro">
        <div>
          <p>Today&apos;s dispatch</p>
          <h2>Ready when you are.</h2>
        </div>
        <div className={`dp-intro-signal ${isOnline ? 'online' : ''}`}><span /> {isOnline ? 'Available nearby' : 'Take a break'}</div>
      </div>
      <div
        className={`flex items-center justify-between rounded-xl p-5 transition-colors ${
          isOnline
            ? 'bg-emerald-700'
            : 'bg-white ring-1 ring-slate-200'
        }`}
      >
        <div>
          <p className={`text-sm font-bold ${isOnline ? 'text-white' : 'text-slate-900'}`}>
            {isOnline ? "You're online" : "You're offline"}
          </p>
          <p className={`text-xs ${isOnline ? 'text-emerald-50/90' : 'text-slate-500'}`}>
            {isOnline ? 'Watching for new delivery offers' : 'Go online to start receiving offers'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isOnline}
          aria-label={isOnline ? 'Go offline' : 'Go online'}
          onClick={handleToggleOnline}
          disabled={toggling || (!isOnline && !!activeOrder)}
          className={`dp-online-toggle ${isOnline ? 'is-online' : ''}`}
        >
          <span className="dp-toggle-knob" />
        </button>
      </div>

      {toggleError && (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{toggleError}</p>
      )}

      {!activeOrder && !visibleOffer && (
        <div className="dp-dispatch-panel">
          <div className="dp-radar" aria-hidden="true">
            <span className="dp-radar-ring dp-radar-ring-one" />
            <span className="dp-radar-ring dp-radar-ring-two" />
            <span className="dp-radar-ring dp-radar-ring-three" />
            <span className="dp-radar-sweep" />
            <span className="dp-radar-center" />
            <span className="dp-radar-dot dp-radar-dot-one" />
            <span className="dp-radar-dot dp-radar-dot-two" />
          </div>
          <div className="dp-dispatch-copy">
            <p className="dp-kicker">Delivery zone</p>
            <h3>{isOnline ? 'Scanning nearby kitchens' : 'Your zone is paused'}</h3>
            <p>{isOnline ? 'We’ll surface the closest offers first.' : 'Go online whenever you’re ready to start earning.'}</p>
            <span className={`dp-gps-pill ${isOnline ? 'active' : ''}`}><span /> {isOnline ? 'GPS active' : 'GPS waiting'}</span>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-10">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
        </div>
      ) : activeOrder ? (
        <ActiveDelivery order={activeOrder} onUpdated={refreshActiveOrder} />
      ) : visibleOffer ? (
        <IncomingOffer offer={visibleOffer} onSettled={() => setPendingOffer(null)} />
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-200 bg-white/60 px-6 py-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-brand-500">
            {isOnline ? <IconBell width={26} height={26} /> : <IconPackage width={26} height={26} />}
          </div>
          <p className="text-sm font-semibold text-slate-700">
            {isOnline ? 'Listening for offers…' : "You're currently offline"}
          </p>
          <p className="max-w-[220px] text-xs text-slate-500">
            {isOnline
              ? "We'll notify you the moment a nearby delivery comes in."
              : 'Flip the switch above whenever you want to start earning.'}
          </p>
        </div>
      )}

      {!activeOrder && !visibleOffer && (
        <div className="dp-route-guide">
          <div className="dp-route-guide-head">
            <div>
              <p className="dp-kicker">Your next move</p>
              <h3>Three simple steps</h3>
            </div>
            <span className="dp-route-line" />
          </div>
          <div className="dp-route-steps">
            <div><b>01</b><strong>Go online</strong><span>Open your zone</span></div>
            <div><b>02</b><strong>Accept</strong><span>Choose a nearby offer</span></div>
            <div><b>03</b><strong>Deliver</strong><span>Earn on every route</span></div>
          </div>
        </div>
      )}
    </div>
  )
}
