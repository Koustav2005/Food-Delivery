import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../utils/supabase'
import { mealLines } from '../../lib/mealCart'
import { useCart } from './CartContext'

/** Puts every dish of one suggested meal in the cart, with its quantity. */
export default function AddMeal({ option, onViewCart }) {
  const { addMany } = useCart()
  const [state, setState] = useState({ busy: false, added: null, error: '' })

  const add = async () => {
    setState({ busy: true, added: null, error: '' })
    // Read the dishes again: prices or availability may have changed.
    const ids = option.picks.map((p) => p.id)
    const [items, groups] = await Promise.all([
      supabase.from('menu_items').select('id, name, price, is_veg, is_available').in('id', ids),
      supabase.from('menu_option_groups').select('*, menu_options(*)').in('menu_item_id', ids),
    ])
    if (items.error || groups.error) {
      setState({ busy: false, added: null, error: 'Couldn’t add the meal. Please try again.' })
      return
    }
    const meal = mealLines(option.picks, items.data, groups.data)
    if (!meal.lines.length) {
      setState({ busy: false, added: null, error: 'These dishes are no longer available.' })
      return
    }
    const added = await addMany({ id: option.picks[0].restaurantId, name: option.restaurant }, meal.lines)
    setState({ busy: false, added: added ? meal : null, error: '' })
  }

  const { busy, added, error } = state
  return (
    <>
      {added ? (
        <>
          <Link className="ai-btn primary ai-view-cart" to="/cart" onClick={onViewCart}>Added. View cart</Link>
          {added.chosen.length > 0 && <small>Chosen for you: {added.chosen.join('; ')}. Change these on the menu if needed.</small>}
          {added.skipped.length > 0 && <small>Not added, no longer available: {added.skipped.join(', ')}.</small>}
        </>
      ) : (
        <button type="button" className="ai-btn primary" onClick={add} disabled={busy}>
          {busy ? 'Adding…' : 'Add all to cart'}
        </button>
      )}
      {error && <p className="ai-error" role="alert">{error}</p>}
    </>
  )
}
