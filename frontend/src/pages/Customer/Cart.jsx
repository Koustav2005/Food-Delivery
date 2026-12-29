import { Link, useNavigate } from 'react-router-dom'
import { describeOptions } from '../../lib/cartOptions'
import { useCart } from './CartContext'
import FoodArt from '../../shared/FoodArt'
import { GoesWellWith } from './Suggestions'

export default function Cart() {
  const { items, restaurantName, setQuantity, subtotal, clear } = useCart()
  const navigate = useNavigate()

  if (items.length === 0) {
    return (
      <div className="cd-empty-state">
        <p>Your cart is empty.</p>
        <Link to="/" className="cd-btn cd-btn-primary">
          Browse restaurants
        </Link>
      </div>
    )
  }

  return (
    <div className="cd-cart-page">
      <h1>Your cart</h1>
      <div className="cd-cart-restaurant">
        <FoodArt name={restaurantName} />
        <div>
          <strong>{restaurantName}</strong>
          <p className="cd-hint">Delivering to your saved address</p>
        </div>
      </div>

      <div className="cd-card">
        <ul className="cd-cart-list">
          {items.map((item) => (
            <li key={item.lineId}>
              <span className="cd-item-name">
                <i className={`cd-veg-dot ${item.isVeg ? 'veg' : 'nonveg'}`} aria-hidden="true" />
                {item.name}
                {item.options?.length > 0 && <small className="cd-item-options">{describeOptions(item.options)}</small>}
              </span>
              <div className="cd-stepper">
                <button type="button" onClick={() => setQuantity(item.lineId, item.quantity - 1)}>
                  −
                </button>
                <span>{item.quantity}</span>
                <button type="button" onClick={() => setQuantity(item.lineId, item.quantity + 1)}>
                  +
                </button>
              </div>
              <span className="cd-item-price">₹{(item.price * item.quantity).toFixed(2)}</span>
            </li>
          ))}
        </ul>

      </div>

      <div className="cd-card">
        <h2>Bill details</h2>
        <div className="cd-cart-summary-row">
          <span>Item total</span>
          <strong>₹{subtotal.toFixed(2)}</strong>
        </div>
        <p className="cd-hint">Delivery fee and taxes are added at checkout.</p>
      </div>

      <div className="cd-cart-actions">
        <button type="button" className="cd-btn cd-btn-secondary" onClick={clear}>
          Clear cart
        </button>
      </div>

      <GoesWellWith items={items} />

      <button type="button" className="cd-cart-fab" onClick={() => navigate('/checkout')}>
        <span>₹{subtotal.toFixed(0)}</span>
        <span>Proceed to checkout</span>
      </button>
    </div>
  )
}
