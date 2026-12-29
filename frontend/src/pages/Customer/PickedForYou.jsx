import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { useAi } from '../../lib/aiApi'
import FoodArt from '../../shared/FoodArt'

export default function PickedForYou() {
  const { data } = useAi('/recommendations')
  const row = useRef(null)
  if (!data?.length) return null

  const scroll = (direction) => row.current.scrollBy({ left: direction * row.current.clientWidth * 0.8, behavior: 'smooth' })

  return (
    <section className="cd-picks" aria-label="Picked for you">
      <header>
        <h2>Picked for you</h2>
        <div>
          <button type="button" aria-label="Scroll back" onClick={() => scroll(-1)}>‹</button>
          <button type="button" aria-label="Scroll forward" onClick={() => scroll(1)}>›</button>
        </div>
      </header>
      <div className="cd-picks-row" ref={row}>
        {data.map((dish) => (
          // Opens the restaurant's menu with this dish already expanded.
          <Link key={dish.id} className="cd-pick" to={`/restaurant/${dish.restaurantId}?dish=${dish.id}`}>
            <span className="cd-pick-photo">
              <FoodArt name={dish.name} src={dish.image} />
              <span className="cd-pick-price">₹{dish.price}</span>
            </span>
            <span className="cd-pick-reason">{dish.reason}</span>
            <strong>
              <i className={`cd-veg-dot ${dish.isVeg ? 'veg' : 'nonveg'}`} role="img" aria-label={dish.isVeg ? 'Veg' : 'Non-veg'} />
              {dish.name}
            </strong>
            <small>{dish.restaurant}</small>
          </Link>
        ))}
      </div>
    </section>
  )
}
