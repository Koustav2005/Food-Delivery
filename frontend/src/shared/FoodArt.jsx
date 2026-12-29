import { CakeSlice, Coffee, CupSoda, Croissant, Drumstick, Pizza, Salad, Soup, Utensils, Wheat } from 'lucide-react'
import './foodArt.css'

// First match wins. Used when a restaurant or dish has no photo yet.
const KINDS = [
  [/pizza|italian|pasta/, Pizza, 'tomato'],
  [/chicken|mutton|kebab|biryani|tikka/, Drumstick, 'saffron'],
  [/chinese|thai|noodle|dosa|idli|south|soup|wok/, Soup, 'leaf'],
  [/naan|roti|bread|paratha/, Wheat, 'wheat'],
  [/dessert|cake|sweet|bakery/, CakeSlice, 'berry'],
  [/chai|coffee|cafe|tea/, Coffee, 'cocoa'],
  [/lassi|juice|beverage|shake|drink/, CupSoda, 'sky'],
  [/salad|healthy|paneer|veg/, Salad, 'leaf'],
  [/breakfast/, Croissant, 'wheat'],
]

// `name` describes the food; `src` is a real photo if there is one.
export default function FoodArt({ name = '', src, className = '' }) {
  if (src) return <img className={`food-art ${className}`} src={src} alt="" loading="lazy" />

  const [, Icon, tone] = KINDS.find(([pattern]) => pattern.test(name.toLowerCase())) ?? [null, Utensils, 'saffron']
  return (
    <span className={`food-art food-art-${tone} ${className}`} aria-hidden="true">
      <Icon strokeWidth={1.4} />
    </span>
  )
}
