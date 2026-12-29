import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import MealScene from './MealScene'

const RECENT_MS = 30 * 60 * 1000

/** Shown once when an order arrives; not for old orders opened from history. */
export default function ArrivedSheet({ order, restaurantName }) {
  const key = `tiffin:arrived:${order.id}`
  const [open, setOpen] = useState(() => !localStorage.getItem(key) && Date.now() - Date.parse(order.delivered_at) < RECENT_MS)
  const done = useRef(null)
  const minutes = Math.round((Date.parse(order.delivered_at) - Date.parse(order.placed_at)) / 60_000)

  useEffect(() => {
    if (!open) return undefined
    // Remembered as soon as it is shown, so a refresh does not repeat it.
    localStorage.setItem(key, '1')
    done.current?.focus()
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, key])

  if (!open) return null
  return (
    <div className="ot-done-backdrop" onClick={() => setOpen(false)} role="presentation">
      <div className="ot-done" role="dialog" aria-modal="true" aria-labelledby="arrived-title" onClick={(e) => e.stopPropagation()}>
        <MealScene />
        <div className="ot-done-body">
          <h2 id="arrived-title">Your food is here!</h2>
          <p>
            {restaurantName ? `${restaurantName} to your door` : 'Delivered to your door'}
            {minutes > 0 ? ` in ${minutes} min` : ''}. Dig in while it's hot.
          </p>
          <Link className="ot-done-rate" to="/orders">Rate your order</Link>
          <button type="button" ref={done} className="ot-done-close" onClick={() => setOpen(false)}>Enjoy your meal</button>
        </div>
      </div>
    </div>
  )
}
