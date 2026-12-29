import { useRef, useState } from 'react'

const THRESHOLD = 0.85
const KNOB_SPACE = 64 // knob width plus the gap on both sides

// Swipe the knob to the end to confirm, so a pocket tap can't change an order.
// Keyboard and screen reader users activate the knob as a normal button.
export default function SlideToConfirm({ label, busy, onConfirm }) {
  const [progress, setProgress] = useState(0)
  const [dragging, setDragging] = useState(false)
  const trackRef = useRef(null)
  const startRef = useRef(0)

  const confirm = async () => {
    setProgress(1)
    navigator.vibrate?.(30)
    await onConfirm()
    setProgress(0)
  }

  const handleDown = (e) => {
    if (busy) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    startRef.current = e.clientX - progress * (trackRef.current.offsetWidth - KNOB_SPACE)
    setDragging(true)
  }

  const handleMove = (e) => {
    if (!dragging) return
    const range = trackRef.current.offsetWidth - KNOB_SPACE
    setProgress(Math.min(1, Math.max(0, (e.clientX - startRef.current) / range)))
  }

  const handleUp = () => {
    if (!dragging) return
    setDragging(false)
    if (progress >= THRESHOLD) confirm()
    else setProgress(0)
  }

  const handleCancel = () => {
    setDragging(false)
    setProgress(0)
  }

  return (
    <div
      ref={trackRef}
      className={`dp-swipe ${dragging ? 'is-dragging' : ''} ${busy ? 'is-busy' : ''}`}
      style={{ '--p': progress }}
    >
      <span className="dp-swipe-trail" />
      <span className="dp-swipe-label" aria-hidden="true">{busy ? 'Confirming…' : label}</span>
      <button
        type="button"
        className="dp-swipe-knob"
        aria-label={label}
        disabled={busy}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleCancel}
        onClick={(e) => e.detail === 0 && confirm()}
      >
        {busy ? (
          <span className="dp-swipe-spinner" />
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        )}
      </button>
    </div>
  )
}
