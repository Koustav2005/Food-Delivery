import { useEffect, useRef } from 'react'

/** Asks before a cart from one restaurant is replaced by another's. */
export default function ReplaceCartDialog({ from, to, count, onKeep, onReplace }) {
  const keep = useRef(null)

  useEffect(() => {
    const opener = document.activeElement
    keep.current?.focus()
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      // Close only this pop-up, not a sheet underneath it.
      e.stopPropagation()
      onKeep()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      opener?.focus?.()
    }
    // Set up once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="cd-confirm-backdrop" onClick={onKeep} role="presentation">
      <div className="cd-confirm" role="alertdialog" aria-modal="true" aria-labelledby="replace-title" aria-describedby="replace-text" onClick={(e) => e.stopPropagation()}>
        <h2 id="replace-title">Start a new cart?</h2>
        <p id="replace-text">
          Your cart has {count} {count === 1 ? 'item' : 'items'} from <strong>{from}</strong>. A cart can hold one restaurant at a time, so adding from <strong>{to}</strong> will remove {count === 1 ? 'it' : 'them'}.
        </p>
        <div className="cd-confirm-actions">
          <button type="button" ref={keep} className="cd-btn cd-btn-secondary" onClick={onKeep}>Keep my cart</button>
          <button type="button" className="cd-btn cd-btn-primary" onClick={onReplace}>Start new cart</button>
        </div>
      </div>
    </div>
  )
}
