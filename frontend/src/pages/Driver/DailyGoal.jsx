import { useState } from 'react'
import { goalProgress } from '../../lib/driverGoal'

/** The driver's own earnings target for the day, kept on this device. */
export default function DailyGoal({ driverId, payouts }) {
  const key = `tiffin:daily-goal:${driverId}`
  const [goal, setGoal] = useState(() => Number(localStorage.getItem(key)) || 500)
  const [draft, setDraft] = useState(null)
  const { earned, left, percent, tripsLeft } = goalProgress(payouts, goal)

  const save = (e) => {
    e.preventDefault()
    const next = Math.round(Number(draft))
    if (next > 0) {
      localStorage.setItem(key, String(next))
      setGoal(next)
    }
    setDraft(null)
  }

  const trips = payouts.filter((p) => Date.parse(p.created_at) >= new Date().setHours(0, 0, 0, 0)).length

  return (
    <section className="dp-card" aria-label="Today">
      <div className="flex items-center gap-5">
        <div className="dp-ring" style={{ '--p': percent }} role="progressbar" aria-label="Progress towards today's goal" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <span>{percent}%</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-slate-500">Earned today</p>
          <p className="dp-money">₹{earned.toFixed(0)}</p>
          <p className="text-sm text-slate-500">
            {trips} {trips === 1 ? 'delivery' : 'deliveries'}
          </p>
        </div>
      </div>

      <div className="mt-4 border-0 border-t border-solid border-slate-100 pt-3">
        {draft === null ? (
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm text-slate-600">
              {left === 0
                ? `₹${goal} goal reached. Anything more is a bonus.`
                : `₹${left.toFixed(0)} to your ₹${goal} goal${tripsLeft ? `, about ${tripsLeft} more ${tripsLeft === 1 ? 'delivery' : 'deliveries'}` : ''}.`}
            </p>
            <button type="button" className="shrink-0 border-0 bg-transparent p-0 text-sm font-bold text-brand-600" onClick={() => setDraft(String(goal))}>
              Change goal
            </button>
          </div>
        ) : (
          <form className="flex gap-2" onSubmit={save}>
            <input
              type="number"
              min="1"
              autoFocus
              aria-label="Daily goal in rupees"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="w-full min-w-0 rounded-md border border-solid border-slate-300 px-3 py-2 text-base font-bold"
            />
            <button type="submit" className="rounded-md border-0 bg-brand-600 px-5 text-sm font-bold text-white">Save</button>
          </form>
        )}
      </div>
    </section>
  )
}
