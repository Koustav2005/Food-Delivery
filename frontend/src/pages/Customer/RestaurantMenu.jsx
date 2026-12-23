import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../utils/supabase'
import { toSelection, validateSelection } from '../../lib/cartOptions'
import { bestsellerIds } from '../../lib/restaurantDiscovery'
import { useCart } from './CartContext'

export default function RestaurantMenu() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { items, addItem, setQuantity, restaurantId } = useCart()

  const [restaurant, setRestaurant] = useState(null)
  const [categories, setCategories] = useState([])
  const [menuItems, setMenuItems] = useState([])
  const [optionGroups, setOptionGroups] = useState({})
  const [customizing, setCustomizing] = useState(null)
  const [bestsellers, setBestsellers] = useState(() => new Set())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    const load = async () => {
      setLoading(true)
      const [{ data: r }, { data: cats }, { data: mi }] = await Promise.all([
        supabase.from('restaurants').select('*').eq('id', id).single(),
        supabase.from('menu_categories').select('*').eq('restaurant_id', id).order('display_order'),
        supabase.from('menu_items').select('*').eq('restaurant_id', id).order('display_order'),
      ])
      if (!active) return
      setRestaurant(r)
      setCategories(cats ?? [])
      setMenuItems(mi ?? [])

      // Option groups (variants / add-ons), keyed by menu item id.
      const itemIds = (mi ?? []).map((m) => m.id)
      const byItem = {}
      if (itemIds.length > 0) {
        const { data: groups } = await supabase
          .from('menu_option_groups')
          .select('*, menu_options(*)')
          .in('menu_item_id', itemIds)
          .order('display_order')
        for (const g of groups ?? []) {
          const options = (g.menu_options ?? [])
            .filter((o) => o.is_available)
            .sort((a, b) => a.display_order - b.display_order)
          if (options.length === 0) continue
          ;(byItem[g.menu_item_id] ??= []).push({ ...g, menu_options: options })
        }
      }
      const { data: popularity } = await supabase
        .from('menu_item_popularity')
        .select('menu_item_id, restaurant_id, times_ordered')
        .eq('restaurant_id', id)
      if (!active) return
      setBestsellers(bestsellerIds(popularity ?? [], id))
      setOptionGroups(byItem)
      setLoading(false)
    }

    load()

    return () => {
      active = false
    }
  }, [id])

  if (loading) return <p className="cd-empty">Loading menu…</p>
  if (!restaurant) return <p className="cd-empty">Restaurant not found.</p>

  // Total across every customization of the same dish.
  const qtyFor = (menuItemId) =>
    restaurantId === id ? items.filter((i) => i.menuItemId === menuItemId).reduce((n, i) => n + i.quantity, 0) : 0
  const onAdd = (item) => {
    if (optionGroups[item.id]?.length) setCustomizing(item)
    else addItem(restaurant, item)
  }
  // "−" on a plain dish drops its line; on a customized dish it trims the most recent line.
  const onRemoveOne = (item) => {
    const lines = items.filter((i) => i.menuItemId === item.id)
    const last = lines[lines.length - 1]
    if (last) setQuantity(last.lineId, last.quantity - 1)
  }
  const itemsFor = (categoryId) => menuItems.filter((m) => m.category_id === categoryId)
  const uncategorized = menuItems.filter((m) => !m.category_id)

  return (
    <div className="cd-menu-page">
      <button type="button" className="cd-back-link" onClick={() => navigate('/')}>
        ← All restaurants
      </button>

      <div className="cd-menu-header">
        {restaurant.cover_image_url && (
          <img className="cd-menu-cover" src={restaurant.cover_image_url} alt="" loading="lazy" />
        )}
        <h1>{restaurant.name}</h1>
        {restaurant.description && <p>{restaurant.description}</p>}
        <div className="cd-menu-meta">
          <span>{[restaurant.address_line, restaurant.city].filter(Boolean).join(', ')}</span>
          <span>~{restaurant.avg_prep_minutes} min</span>
          <span className={restaurant.is_open ? 'cd-open' : 'cd-closed'}>
            {restaurant.is_open ? 'Open now' : 'Currently closed'}
          </span>
        </div>
      </div>

      {categories.map((cat) => (
        <MenuSection
          key={cat.id}
          title={cat.name}
          items={itemsFor(cat.id)}
          qtyFor={qtyFor}
          optionGroups={optionGroups}
          bestsellers={bestsellers}
          onAdd={onAdd}
          onRemoveOne={onRemoveOne}
        />
      ))}
      {uncategorized.length > 0 && (
        <MenuSection
          title="More items"
          items={uncategorized}
          qtyFor={qtyFor}
          optionGroups={optionGroups}
          bestsellers={bestsellers}
          onAdd={onAdd}
          onRemoveOne={onRemoveOne}
        />
      )}

      {customizing && (
        <OptionSheet
          item={customizing}
          groups={optionGroups[customizing.id]}
          onClose={() => setCustomizing(null)}
          onConfirm={(selection) => {
            addItem(restaurant, customizing, selection)
            setCustomizing(null)
          }}
        />
      )}

      {items.length > 0 && restaurantId === id && (
        <Link to="/cart" className="cd-cart-fab">
          View cart · {items.reduce((n, i) => n + i.quantity, 0)} items
        </Link>
      )}
    </div>
  )
}

function MenuSection({ title, items, qtyFor, optionGroups, bestsellers, onAdd, onRemoveOne }) {
  if (items.length === 0) return null
  return (
    <div className="cd-menu-section">
      <h2>{title}</h2>
      <ul>
        {items.map((item) => {
          const qty = qtyFor(item.id)
          return (
            <li key={item.id} className={!item.is_available ? 'unavailable' : ''}>
              <div className="cd-menu-item-info">
                <span className="cd-item-name">
                  <i className={`cd-veg-dot ${item.is_veg ? 'veg' : 'nonveg'}`} aria-hidden="true" />
                  {item.image_url && <img className="cd-item-thumb" src={item.image_url} alt="" loading="lazy" />}
                  {item.name}
                  {bestsellers.has(item.id) && <span className="cd-bestseller">Bestseller</span>}
                </span>
                {item.description && <p>{item.description}</p>}
                <span className="cd-item-price">
                  ₹{item.price}
                  {optionGroups[item.id]?.length > 0 && <small className="cd-customizable"> · Customisable</small>}
                </span>
                {!item.is_available && <span className="cd-unavailable-tag">Currently unavailable</span>}
              </div>

              {item.is_available && (
                <div className="cd-item-action">
                  {qty === 0 ? (
                    <button type="button" className="cd-add-btn" onClick={() => onAdd(item)}>
                      Add
                    </button>
                  ) : (
                    <div className="cd-stepper">
                      <button type="button" onClick={() => onRemoveOne(item)}>
                        −
                      </button>
                      <span>{qty}</span>
                      <button type="button" onClick={() => onAdd(item)}>
                        +
                      </button>
                    </div>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function OptionSheet({ item, groups, onClose, onConfirm }) {
  const [selection, setSelection] = useState(() =>
    // Pre-pick the first option of single-choice required groups (e.g. Size).
    groups
      .filter((g) => g.min_select === 1 && g.max_select === 1)
      .map((g) => toSelection(g, g.menu_options[0])),
  )
  const [showErrors, setShowErrors] = useState(false)

  const errors = validateSelection(groups, selection)
  const isPicked = (optionId) => selection.some((s) => s.optionId === optionId)

  const toggle = (group, option) => {
    setSelection((prev) => {
      if (prev.some((s) => s.optionId === option.id)) return prev.filter((s) => s.optionId !== option.id)
      // Single-choice groups behave like radios: replace the previous pick.
      if (group.max_select === 1) return [...prev.filter((s) => s.groupId !== group.id), toSelection(group, option)]
      const inGroup = prev.filter((s) => s.groupId === group.id).length
      if (inGroup >= group.max_select) return prev
      return [...prev, toSelection(group, option)]
    })
  }

  const total = Number(item.price) + selection.reduce((sum, s) => sum + s.price, 0)

  const confirm = () => {
    if (Object.keys(errors).length > 0) {
      setShowErrors(true)
      return
    }
    onConfirm(selection)
  }

  return (
    <div className="cd-sheet-backdrop" onClick={onClose} role="presentation">
      <div
        className="cd-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`Customise ${item.name}`}
        onClick={(e) => e.stopPropagation()}
      >
        <h2>{item.name}</h2>

        {groups.map((group) => (
          <fieldset key={group.id} className="cd-option-group">
            <legend>
              {group.name}
              <small>
                {group.min_select >= 1 ? 'Required' : 'Optional'}
                {group.max_select > 1 ? ` · up to ${group.max_select}` : ''}
              </small>
            </legend>
            {group.menu_options.map((option) => (
              <label key={option.id} className="cd-option-row">
                <input
                  type={group.max_select === 1 ? 'radio' : 'checkbox'}
                  name={group.id}
                  checked={isPicked(option.id)}
                  onChange={() => toggle(group, option)}
                />
                <span>{option.name}</span>
                <span className="cd-option-price">
                  {Number(option.price_delta) > 0 ? `+₹${Number(option.price_delta)}` : ''}
                </span>
              </label>
            ))}
            {showErrors && errors[group.id] && <p className="cd-option-error">{errors[group.id]}</p>}
          </fieldset>
        ))}

        <div className="cd-sheet-actions">
          <button type="button" className="cd-btn cd-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="cd-btn cd-btn-primary" onClick={confirm}>
            Add to cart · ₹{total.toFixed(2)}
          </button>
        </div>
      </div>
    </div>
  )
}
