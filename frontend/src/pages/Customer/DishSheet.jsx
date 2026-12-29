import { useEffect, useRef } from 'react'
import FoodArt from '../../shared/FoodArt'

/** A dish opened up: large photo, details and the add button. */
export default function DishSheet({ item, qty, bestseller, customisable, onAdd, onRemoveOne, onClose }) {
  const close = useRef(null)

  useEffect(() => {
    const opener = document.activeElement
    const overflow = document.body.style.overflow
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    close.current?.focus()
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', onKey)
      opener?.focus?.()
    }
    // Set up once per opening; `onClose` only clears the parent's state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="cd-dish-backdrop" onClick={onClose} role="presentation">
      <button type="button" ref={close} className="cd-dish-close" aria-label="Close" onClick={onClose}>×</button>
      <div className="cd-dish-sheet" role="dialog" aria-modal="true" aria-label={item.name} onClick={(e) => e.stopPropagation()}>
        <div className="cd-dish-photo">
          <FoodArt name={item.name} src={item.image_url} />
        </div>
        <div className="cd-dish-body">
          <div className="cd-dish-info">
            <span className="cd-dish-marks">
              <i className={`cd-veg-dot ${item.is_veg ? 'veg' : 'nonveg'}`} role="img" aria-label={item.is_veg ? 'Veg' : 'Non-veg'} />
              {bestseller && <span className="cd-bestseller">Bestseller</span>}
            </span>
            <h2>{item.name}</h2>
            <span className="cd-item-price">₹{item.price}</span>
          </div>
          <div className="cd-dish-action">
            {!item.is_available ? (
              <span className="cd-unavailable-tag">Currently unavailable</span>
            ) : qty === 0 ? (
              <button type="button" className="cd-add-btn" onClick={onAdd}>Add</button>
            ) : (
              <div className="cd-stepper">
                <button type="button" aria-label="Remove one" onClick={onRemoveOne}>−</button>
                <span>{qty}</span>
                <button type="button" aria-label="Add one more" onClick={onAdd}>+</button>
              </div>
            )}
            {customisable && item.is_available && <small>Customisable</small>}
          </div>
          {item.description && <p>{item.description}</p>}
        </div>
      </div>
    </div>
  )
}
