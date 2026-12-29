import { useEffect, useState } from 'react'
import { getDriverPayouts } from '../../lib/supabaseQueries'
import { dailyEarnings } from '../../lib/driverGoal'
import { IconWallet } from './icons'

const STATUS_STYLES = {
  PENDING: 'bg-amber-100 text-amber-700',
  PAID: 'bg-emerald-100 text-emerald-700',
  FAILED: 'bg-red-100 text-red-700',
}

export default function DriverEarnings({ driver }) {
  const [payouts, setPayouts] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const load = () =>
      getDriverPayouts(driver.id).then(({ data }) => {
        if (!active) return
        // Keep what is on screen if a refresh fails.
        if (data) setPayouts(data)
        setLoading(false)
      })
    load()
    // A new payout turns from pending to paid while this page is open.
    const polling = setInterval(load, 3000)
    return () => {
      active = false
      clearInterval(polling)
    }
  }, [driver.id])

  const totals = payouts.reduce(
    (acc, p) => {
      if (p.status === 'PAID') acc.paid += Number(p.amount)
      else if (p.status === 'PENDING') acc.pending += Number(p.amount)
      return acc
    },
    { pending: 0, paid: 0 },
  )

  const week = dailyEarnings(payouts)
  const weekTotal = week.reduce((sum, day) => sum + day.amount, 0)
  const best = Math.max(1, ...week.map((day) => day.amount))

  return (
    <div className="dp-rise-in flex flex-col gap-4 pt-4">
      <section className="dp-card" aria-label="Last 7 days">
        <p className="text-sm text-slate-500">Last 7 days</p>
        <p className="dp-money">₹{weekTotal.toFixed(0)}</p>
        <ol className="dp-bars">
          {week.map((day, i) => (
            <li key={day.date.getTime()} className={i === week.length - 1 ? 'is-today' : ''}>
              <span className="dp-bar-value">{day.amount > 0 ? `₹${day.amount.toFixed(0)}` : ''}</span>
              <span className="dp-bar-track">
                <span style={{ height: `${(day.amount / best) * 100}%` }} />
              </span>
              <span>{i === week.length - 1 ? 'Today' : day.date.toLocaleDateString([], { weekday: 'short' })}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <div className="dp-tile bg-amber-100 text-amber-900">
          <p className="text-sm font-semibold">Pending</p>
          <p className="mt-1 text-2xl font-extrabold">₹{totals.pending.toFixed(2)}</p>
        </div>
        <div className="dp-tile bg-emerald-100 text-emerald-900">
          <p className="text-sm font-semibold">Paid out</p>
          <p className="mt-1 text-2xl font-extrabold">₹{totals.paid.toFixed(2)}</p>
        </div>
      </div>

      <div className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
        <div className="flex items-center gap-2">
          <IconWallet width={16} height={16} className="text-slate-400" />
          <h3 className="text-sm font-bold text-slate-900">Payout history</h3>
        </div>
        {loading ? (
          <div className="flex justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
          </div>
        ) : payouts.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No payouts yet.</p>
        ) : (
          <ul className="mt-2 list-none divide-y divide-slate-100 p-0">
            {payouts.map((payout) => (
              <li key={payout.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{payout.order?.restaurant?.name ?? 'Order'}</p>
                  <p className="text-xs text-slate-400">
                    #{payout.order_id.slice(0, 8)}
                    {payout.paid_at ? ` · Paid ${new Date(payout.paid_at).toLocaleDateString()}` : ''}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-slate-900">₹{Number(payout.amount).toFixed(2)}</p>
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLES[payout.status]}`}
                  >
                    {payout.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
