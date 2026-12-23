import { useEffect, useState } from 'react'
import { acceptOffer, rejectOffer } from '../../lib/supabaseQueries'
import { IconMapPin, IconStore } from './icons'

const OFFER_TTL_SECONDS = 30
const RING_RADIUS = 20
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

export default function IncomingOffer({ offer, onSettled }) {
  const [secondsLeft, setSecondsLeft] = useState(OFFER_TTL_SECONDS)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const deadline = new Date(offer.offered_at).getTime() + OFFER_TTL_SECONDS * 1000
    const tick = () => setSecondsLeft(Math.max(0, Math.round((deadline - Date.now()) / 1000)))
    tick()
    const interval = setInterval(tick, 1000)
    return () => clearInterval(interval)
  }, [offer.offered_at])

  const expired = secondsLeft <= 0
  const restaurant = offer.order?.restaurant
  const progress = secondsLeft / OFFER_TTL_SECONDS
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress)

  const handleAccept = async () => {
    setBusy(true)
    setError('')
    const { error: acceptError } = await acceptOffer(offer)
    setBusy(false)
    if (acceptError) {
      setError(acceptError.message)
      return
    }
    onSettled()
  }

  const handleReject = async () => {
    setBusy(true)
    setError('')
    const { error: rejectError } = await rejectOffer(offer.id)
    setBusy(false)
    if (rejectError) {
      setError(rejectError.message)
      return
    }
    onSettled()
  }

  return (
    <div className="dp-rise-in overflow-hidden rounded-xl bg-brand-600 p-[1px]">
      <div className="rounded-xl bg-white p-5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-brand-600">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
            New delivery offer
          </span>
          <div className="relative flex h-11 w-11 items-center justify-center">
            <svg width="44" height="44" viewBox="0 0 44 44" className="-rotate-90">
              <circle cx="22" cy="22" r={RING_RADIUS} fill="none" stroke="#ede9fe" strokeWidth="3" />
              <circle
                cx="22"
                cy="22"
                r={RING_RADIUS}
                fill="none"
                stroke={expired ? '#cbd5e1' : '#7c3aed'}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
                style={{ transition: 'stroke-dashoffset 1s linear' }}
              />
            </svg>
            <span className={`absolute text-sm font-bold ${expired ? 'text-slate-400' : 'text-brand-700'}`}>
              {expired ? '--' : secondsLeft}
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-500">
            <IconStore width={22} height={22} />
          </div>
          <div>
            <h3 className="text-lg font-bold leading-tight text-slate-900">{restaurant?.name ?? 'Restaurant'}</h3>
            <p className="flex items-center gap-1 text-sm text-slate-500">
              <IconMapPin width={13} height={13} className="shrink-0 text-slate-400" />
              {restaurant?.address_line}
              {restaurant?.city ? `, ${restaurant.city}` : ''}
            </p>
          </div>
        </div>

        {offer.order?.total != null && (
          <div className="mt-4 flex items-center justify-between rounded-md bg-slate-50 px-4 py-3">
            <span className="text-xs font-medium text-slate-500">Order total</span>
            <span className="text-sm font-bold text-slate-900">₹{offer.order.total}</span>
          </div>
        )}

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        {expired ? (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-center text-sm font-medium text-slate-500">
            This offer expired.
          </p>
        ) : (
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={handleReject}
              disabled={busy}
              className="flex-1 rounded-md border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Reject
            </button>
            <button
              type="button"
              onClick={handleAccept}
              disabled={busy}
              className="flex-1 rounded-md bg-brand-600 hover:bg-brand-700 py-3 text-sm font-bold text-white transition disabled:opacity-50"
            >
              {busy ? 'Working…' : 'Accept'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
