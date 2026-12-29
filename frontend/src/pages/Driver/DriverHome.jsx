import { useEffect, useState } from 'react'
import { getDriverPayouts, getOpenSession, goOffline, goOnline } from '../../lib/supabaseQueries'
import { unlockOfferAlerts } from '../../lib/offerAlert'
import IncomingOffer from './IncomingOffer'
import ActiveDelivery from './ActiveDelivery'
import { IconBell, IconPackage } from './icons'

export default function DriverHome({ driver, onDriverChange, dispatch }) {
  const [sessionId, setSessionId] = useState(null)
  const [toggling, setToggling] = useState(false)
  const [toggleError, setToggleError] = useState('')

  const [today, setToday] = useState({ earned: 0, trips: 0 })
  const { activeOrder, offer: visibleOffer, loading, refreshActiveOrder, settleOffer } = dispatch
  const isOnline = driver.is_online

  useEffect(() => {
    let active = true
    getOpenSession(driver.id).then(({ data }) => {
      if (active) setSessionId(data?.id ?? null)
    })
    return () => {
      active = false
    }
  }, [driver.id])

  // Reload after a delivery ends, when a new payout appears.
  useEffect(() => {
    let active = true
    getDriverPayouts(driver.id).then(({ data }) => {
      const midnight = new Date().setHours(0, 0, 0, 0)
      const rows = (data ?? []).filter((p) => Date.parse(p.created_at) >= midnight)
      if (active) setToday({ earned: rows.reduce((sum, p) => sum + Number(p.amount), 0), trips: rows.length })
    })
    return () => {
      active = false
    }
  }, [driver.id, activeOrder])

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

    // Browsers only allow sound and notification prompts from a user gesture.
    unlockOfferAlerts()
    const { data: session, error } = await goOnline(driver.id)
    setToggling(false)
    if (error) {
      setToggleError(error.message)
      return
    }
    setSessionId(session.id)
    onDriverChange({ ...driver, is_online: true })
  }

  // A delivery takes over the screen, like other partner apps.
  if (activeOrder) return <ActiveDelivery key={activeOrder.id} order={activeOrder} onUpdated={refreshActiveOrder} />

  return (
    <div className="flex flex-col gap-4 pt-4">
      <div className="flex items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-lg">
        <div>
          <h2 className="text-xl font-bold">{isOnline ? "You're online" : "You're offline"}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {isOnline ? 'New delivery offers will pop up here.' : 'Go online to start receiving offers.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isOnline}
          aria-label={isOnline ? 'Go offline' : 'Go online'}
          onClick={handleToggleOnline}
          disabled={toggling}
          className={`dp-online-toggle ${isOnline ? 'is-online' : ''}`}
        >
          <span className="dp-toggle-knob" />
        </button>
      </div>

      {(toggleError || dispatch.error) && (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">
          {toggleError || `Couldn't load your deliveries: ${dispatch.error}`}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white p-4 shadow-lg">
          <p className="text-2xl font-extrabold text-emerald-700">₹{today.earned.toFixed(0)}</p>
          <p className="text-sm text-slate-500">Earned today</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-lg">
          <p className="text-2xl font-extrabold">{today.trips}</p>
          <p className="text-sm text-slate-500">Deliveries today</p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-solid border-brand-200 border-t-brand-600" />
        </div>
      ) : visibleOffer ? (
        <IncomingOffer key={`${visibleOffer.id}-${visibleOffer.offered_at}`} offer={visibleOffer} onSettled={settleOffer} />
      ) : (
        <div className="flex flex-col items-center gap-4 rounded-2xl bg-white px-6 py-10 text-center shadow-lg">
          <div className={`dp-waiting ${isOnline ? 'is-live' : ''}`}>
            {isOnline ? <IconBell width={34} height={34} /> : <IconPackage width={34} height={34} />}
          </div>
          <div>
            <h3 className="text-lg font-bold">{isOnline ? 'Looking for orders nearby' : 'You are taking a break'}</h3>
            <p className="mt-1 text-sm text-slate-500">
              {isOnline ? 'Keep this page open so we can reach you.' : 'Flip the switch above when you are ready.'}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
