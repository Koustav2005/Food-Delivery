import { useEffect, useState } from 'react'
import { getOrderStatusHistory, subscribeToOrderStatusHistory } from '../../lib/supabaseQueries'

const STEPS = [
  'PLACED',
  'RESTAURANT_ACCEPTED',
  'PREPARING',
  'READY',
  'DRIVER_ASSIGNED',
  'PICKED_UP',
  'DELIVERED',
]

const STEP_LABELS = {
  PLACED: 'Placed',
  RESTAURANT_ACCEPTED: 'Accepted',
  PREPARING: 'Preparing',
  READY: 'Ready',
  DRIVER_ASSIGNED: 'Assigned',
  PICKED_UP: 'Picked up',
  DELIVERED: 'Delivered',
}

export default function OrderStatusStepper({ orderId }) {
  const [history, setHistory] = useState([])

  useEffect(() => {
    let active = true

    const load = async () => {
      const { data } = await getOrderStatusHistory(orderId)
      if (active) setHistory(data ?? [])
    }
    load()

    const unsubscribe = subscribeToOrderStatusHistory(orderId, load)
    return () => {
      active = false
      unsubscribe()
    }
  }, [orderId])

  const reached = new Set(history.map((h) => h.status))
  const lastIndex = STEPS.reduce(
    (max, step, i) => (reached.has(step) ? i : max),
    -1,
  )

  return (
    <ol className="flex items-center justify-between gap-1">
      {STEPS.map((step, i) => {
        const done = i <= lastIndex
        const current = i === lastIndex
        return (
          <li key={step} className="flex flex-1 flex-col items-center gap-1 text-center">
            <div className="flex w-full items-center">
              <span
                className={`h-1 flex-1 rounded-full transition-colors ${i === 0 ? 'opacity-0' : done ? 'bg-brand-600' : 'bg-slate-200'}`}
                aria-hidden="true"
              />
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                  done ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-500'
                } ${current ? 'ring-4 ring-brand-100' : ''}`}
              >
                {done ? '✓' : i + 1}
              </span>
              <span
                className={`h-1 flex-1 rounded-full transition-colors ${i === STEPS.length - 1 ? 'opacity-0' : i < lastIndex ? 'bg-brand-600' : 'bg-slate-200'}`}
                aria-hidden="true"
              />
            </div>
            <span className={`text-[10px] font-medium leading-tight ${done ? 'text-slate-700' : 'text-slate-400'}`}>
              {STEP_LABELS[step]}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
