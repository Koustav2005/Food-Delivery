import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getActiveOrder,
  getDriver,
  getPendingOffer,
  subscribeToDriverOrders,
  subscribeToOffers,
  updateDriverLocation,
} from '../../lib/supabaseQueries'
import { alertNewOffer, unlockOfferAlerts } from '../../lib/offerAlert'
import { socket } from '../../realtime/socket'

// Bengaluru city-centre fallback for the mock GPS walk when the driver has
// no last-known position yet.
const DEFAULT_LAT = 12.9716
const DEFAULT_LNG = 77.5946
const LOCATION_PING_MS = 5000
const POLL_MS = 5000

// Active delivery, incoming offers and location pings for the signed-in driver.
export default function useDriverDispatch(driver) {
  const driverId = driver?.id
  const isOnline = Boolean(driver?.is_online)

  const [activeOrder, setActiveOrder] = useState(null)
  const [pendingOffer, setPendingOffer] = useState(null)
  const [loading, setLoading] = useState(true)
  const [orderError, setOrderError] = useState('')
  const [offerError, setOfferError] = useState('')

  const alertedRef = useRef(null)

  const hasActiveOrder = Boolean(activeOrder)
  const offer = isOnline && !activeOrder ? pendingOffer : null

  // Active order: tracked regardless of online status, so an in-progress
  // delivery is never hidden if the driver toggles offline mid-run.
  const refreshActiveOrder = useCallback(async () => {
    const { data, error } = await getActiveOrder(driverId)
    // Keep what's on screen if the request failed (flaky mobile network).
    if (!error) setActiveOrder(data ?? null)
    setOrderError(error?.message ?? '')
    setLoading(false)
  }, [driverId])

  useEffect(() => {
    if (!driverId) return undefined
    const load = async () => {
      await refreshActiveOrder()
    }
    load()
    const polling = setInterval(refreshActiveOrder, POLL_MS)
    const unsubscribe = subscribeToDriverOrders(driverId, refreshActiveOrder)
    return () => {
      clearInterval(polling)
      unsubscribe()
    }
  }, [driverId, refreshActiveOrder])

  // Offers: only relevant while online and with no delivery already running.
  // Socket.IO is the fast path; Supabase realtime and polling are fallbacks.
  useEffect(() => {
    if (!driverId || !isOnline || hasActiveOrder) return undefined

    let active = true
    const refreshOffer = async () => {
      const { data, error } = await getPendingOffer(driverId)
      if (!active) return
      if (!error) setPendingOffer(data ?? null)
      setOfferError(error?.message ?? '')
    }
    // The server forgets rooms on disconnect, so rejoin on every connect
    // (backend restart, phone waking up, network change).
    const join = () => {
      socket.emit('join:driver', driverId)
      refreshOffer()
    }
    const onVisible = () => {
      if (!document.hidden) refreshOffer()
    }

    join()
    socket.on('connect', join)
    socket.on('offer:new', refreshOffer)
    socket.on('offer:expired', refreshOffer)
    document.addEventListener('visibilitychange', onVisible)
    const polling = setInterval(refreshOffer, POLL_MS)
    const unsubscribe = subscribeToOffers(driverId, refreshOffer)

    return () => {
      active = false
      socket.off('connect', join)
      socket.off('offer:new', refreshOffer)
      socket.off('offer:expired', refreshOffer)
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(polling)
      unsubscribe()
      setPendingOffer(null)
    }
  }, [driverId, isOnline, hasActiveOrder])

  // Alert once per offer, not on every refresh.
  useEffect(() => {
    if (!offer) return
    const key = `${offer.id}-${offer.offered_at}`
    if (alertedRef.current === key) return
    alertedRef.current = key
    alertNewOffer(offer.order?.restaurant?.name)
  }, [offer])

  // After a page reload the driver is already online, so there was no toggle
  // tap to enable sound. Use the first tap anywhere.
  useEffect(() => {
    window.addEventListener('pointerdown', unlockOfferAlerts, { once: true })
    return () => window.removeEventListener('pointerdown', unlockOfferAlerts)
  }, [])

  // Mock geolocation: while online and idle, drift the driver's position a
  // little. During a delivery the backend moves the driver along the route
  // instead, so this must not overwrite it.
  useEffect(() => {
    if (!driverId || !isOnline || loading || hasActiveOrder) return undefined

    let active = true
    let interval
    const start = async () => {
      // Continue from where the last delivery left the driver.
      const { data } = await getDriver(driverId)
      if (!active) return
      let position = { lat: data?.current_lat ?? DEFAULT_LAT, lng: data?.current_lng ?? DEFAULT_LNG }

      const ping = () => {
        position = {
          lat: position.lat + (Math.random() - 0.5) * 0.002,
          lng: position.lng + (Math.random() - 0.5) * 0.002,
        }
        // A Supabase query is only sent once something awaits it. This ping is
        // also the heartbeat the backend uses to decide who can get offers.
        updateDriverLocation(driverId, position.lat, position.lng).then(({ error }) => {
          if (error) console.warn('Location ping failed:', error.message)
        })
      }
      ping()
      interval = setInterval(ping, LOCATION_PING_MS)
    }
    start()

    return () => {
      active = false
      clearInterval(interval)
    }
  }, [driverId, isOnline, loading, hasActiveOrder])

  const settleOffer = useCallback(async () => {
    setPendingOffer(null)
    await refreshActiveOrder()
  }, [refreshActiveOrder])

  return { activeOrder, offer, loading, error: orderError || offerError, refreshActiveOrder, settleOffer }
}
