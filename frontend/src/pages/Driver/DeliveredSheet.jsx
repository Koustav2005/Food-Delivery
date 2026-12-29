import { useEffect, useRef } from 'react'
import DeliveryScene from './DeliveryScene'

/** Celebrates a completed delivery; rises from the bottom of the screen. */
export default function DeliveredSheet({ name, earning, tip, trips, today, onClose }) {
  const done = useRef(null)

  useEffect(() => {
    done.current?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="dp-done-backdrop" onClick={onClose} role="presentation">
      <div className="dp-done" role="dialog" aria-modal="true" aria-labelledby="done-title" onClick={(e) => e.stopPropagation()}>
        <DeliveryScene />
        <div className="dp-done-body">
          <h2 id="done-title">Delivered! Great job{name ? `, ${name}` : ''}</h2>
          <p>Someone is about to enjoy a hot meal because of you.</p>
          <div className="dp-done-earned">
            <strong>+₹{earning.toFixed(0)}</strong>
            <span>{tip > 0 ? `including a ₹${tip.toFixed(0)} tip from the customer` : 'earned on this delivery'}</span>
          </div>
          {trips > 0 && (
            <p>
              {trips} {trips === 1 ? 'delivery' : 'deliveries'} and ₹{today.toFixed(0)} so far today.
            </p>
          )}
          <button type="button" ref={done} onClick={onClose}>Continue</button>
        </div>
      </div>
    </div>
  )
}
