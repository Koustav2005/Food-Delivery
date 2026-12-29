import { useAi } from '../../lib/aiApi'
import { DishCard } from './AiAssistant'
import '../../shared/ai.css'

function Row({ title, dishes }) {
  if (!dishes?.length) return null
  return (
    <section aria-label={title}>
      <h2 className="cd-section-title">{title}</h2>
      <div className="ai-row">
        {dishes.map((dish) => <DishCard key={dish.id} dish={dish} note={dish.reason} />)}
      </div>
    </section>
  )
}

export function GoesWellWith({ items }) {
  const itemIds = [...new Set(items.map((i) => i.menuItemId))].sort()
  const { data } = useAi(itemIds.length ? '/pairs' : null, { itemIds })
  return <Row title="People also add" dishes={data} />
}

export function RestaurantInsight({ restaurantId }) {
  const { data: eta } = useAi(`/eta/${restaurantId}`)
  const { data: review } = useAi(`/restaurants/${restaurantId}/review-summary`)
  return (
    <>
      {eta && (
        <p className="ai-note">
          <b>Estimated delivery</b>
          {eta.low}–{eta.high} min to your address{eta.basedOnHistory ? ', based on this kitchen’s recent orders' : ''}
        </p>
      )}
      {review?.summary && (
        <p className="ai-note">
          <b>What diners say, summarised by AI</b>
          {review.summary}
        </p>
      )}
    </>
  )
}
