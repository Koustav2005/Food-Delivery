import { useEffect, useState } from 'react'
import { supabase } from '../../utils/supabase'
import { IconStore, IconFileText, IconMapPin, IconCheck } from '../Auth/icons'
import './RestaurantDashboard.css'
import FoodArt from '../../shared/FoodArt'
import Analytics from './Analytics'
import { ItemHelpers, MenuScan } from './MenuAi'
import ItemEditor from './ItemEditor'
import { uploadPartnerImage } from '../../lib/uploadImage'

const TABS = ['orders', 'analytics', 'menu', 'settings']

const STATUS_ACTIONS = {
  PLACED: [
    { label: 'Accept', next: 'RESTAURANT_ACCEPTED' },
    { label: 'Reject', next: 'RESTAURANT_REJECTED', needsReason: true },
  ],
  RESTAURANT_ACCEPTED: [{ label: 'Start preparing', next: 'PREPARING' }],
  PREPARING: [{ label: 'Mark ready', next: 'READY' }],
}

const STATUS_LABELS = {
  PLACED: 'New order',
  RESTAURANT_ACCEPTED: 'Accepted',
  RESTAURANT_REJECTED: 'Rejected',
  PREPARING: 'Preparing',
  READY: 'Ready for pickup',
  DRIVER_ASSIGNED: 'Driver assigned',
  PICKED_UP: 'Picked up',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
}

// The order board is split the way a kitchen works.
const ORDER_VIEWS = [
  { id: 'new', label: 'New', statuses: ['PLACED'] },
  { id: 'kitchen', label: 'In kitchen', statuses: ['RESTAURANT_ACCEPTED', 'PREPARING'] },
  { id: 'out', label: 'Ready & out', statuses: ['READY', 'DRIVER_ASSIGNED', 'PICKED_UP'] },
  { id: 'past', label: 'Past', statuses: ['DELIVERED', 'CANCELLED', 'RESTAURANT_REJECTED'] },
]

const DEFAULT_MENU = [
  {
    category: 'Starters',
    items: [
      { name: 'Paneer Tikka', price: 220, isVeg: true },
      { name: 'Chicken 65', price: 260, isVeg: false },
    ],
  },
  {
    category: 'Main Course',
    items: [
      { name: 'Paneer Butter Masala', price: 240, isVeg: true },
      { name: 'Butter Chicken', price: 280, isVeg: false },
      { name: 'Veg Biryani', price: 220, isVeg: true },
    ],
  },
  {
    category: 'Breads',
    items: [
      { name: 'Butter Naan', price: 45, isVeg: true },
      { name: 'Tandoori Roti', price: 30, isVeg: true },
    ],
  },
  {
    category: 'Beverages',
    items: [
      { name: 'Masala Chai', price: 40, isVeg: true },
      { name: 'Sweet Lassi', price: 60, isVeg: true },
    ],
  },
]

async function seedDefaultMenu(restaurantId) {
  for (const [categoryIndex, group] of DEFAULT_MENU.entries()) {
    const { data: category } = await supabase
      .from('menu_categories')
      .insert({ restaurant_id: restaurantId, name: group.category, display_order: categoryIndex })
      .select()
      .single()
    if (!category) continue
    await supabase.from('menu_items').insert(
      group.items.map((item, itemIndex) => ({
        restaurant_id: restaurantId,
        category_id: category.id,
        name: item.name,
        price: item.price,
        is_veg: item.isVeg,
        display_order: itemIndex,
      })),
    )
  }
}

export default function RestaurantDashboard({ user }) {
  const [restaurant, setRestaurant] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('orders')

  useEffect(() => {
    let active = true
    supabase
      .from('restaurants')
      .select('*')
      .eq('owner_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (active) {
          setRestaurant(data)
          setLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [user.id])

  if (loading) return null

  if (!restaurant) {
    return <RestaurantSetup user={user} onCreated={setRestaurant} />
  }

  return (
    <div className="rd-page">
      <header className="rd-header">
        <div className="rd-header-left">
          <div className="rd-avatar">{restaurant.name.trim()[0]?.toUpperCase() ?? '?'}</div>
          <div className="rd-header-info">
            <h1>{restaurant.name}</h1>
            <span className={`rd-open-pill ${restaurant.is_open ? 'open' : 'closed'}`}>
              {restaurant.is_open ? 'Accepting orders' : 'Closed'}
            </span>
            <RatingSummary restaurantId={restaurant.id} />
          </div>
        </div>
        <button type="button" className="rd-btn rd-btn-secondary" onClick={() => supabase.auth.signOut()}>
          Sign out
        </button>
      </header>

      <nav className="rd-tabs">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            className={tab === t ? 'active' : ''}
            onClick={() => setTab(t)}
          >
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </nav>

      {tab === 'orders' && <OrdersTab restaurant={restaurant} />}
      {tab === 'analytics' && <Analytics restaurant={restaurant} />}
      {tab === 'menu' && <MenuTab restaurant={restaurant} />}
      {tab === 'settings' && <SettingsTab restaurant={restaurant} onUpdated={setRestaurant} />}
    </div>
  )
}

function RestaurantSetup({ user, onCreated }) {
  const [form, setForm] = useState({ name: '', description: '', addressLine: '', city: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const setField = (field, value) => setForm((prev) => ({ ...prev, [field]: value }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.name.trim() || !form.city.trim()) {
      setError('Restaurant name and city are required')
      return
    }
    setSaving(true)
    setError('')
    const { data, error: insertError } = await supabase
      .from('restaurants')
      .insert({
        owner_id: user.id,
        name: form.name,
        description: form.description,
        address_line: form.addressLine,
        city: form.city,
      })
      .select()
      .single()
    if (insertError) {
      setSaving(false)
      setError(insertError.message)
      return
    }
    await seedDefaultMenu(data.id)
    setSaving(false)
    onCreated(data)
  }

  return (
    <div className="rd-page rd-setup">
      <div className="rd-setup-card">
        <div className="rd-setup-icon">
          <IconStore />
        </div>
        <h1>Set up your restaurant</h1>
        <p>Tell customers who you are before you start taking orders.</p>

        <form onSubmit={handleSubmit} noValidate>
          <div className="rd-field">
            <label htmlFor="rs-name">Restaurant name</label>
            <div className="rd-input-wrap">
              <IconStore className="rd-input-icon" />
              <input
                id="rs-name"
                placeholder="Spice Route Kitchen"
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
              />
            </div>
          </div>

          <div className="rd-field">
            <label htmlFor="rs-description">Description</label>
            <div className="rd-input-wrap rd-input-wrap-textarea">
              <IconFileText className="rd-input-icon" />
              <textarea
                id="rs-description"
                rows={3}
                placeholder="What makes your food special?"
                value={form.description}
                onChange={(e) => setField('description', e.target.value)}
              />
            </div>
          </div>

          <div className="rd-field-row">
            <div className="rd-field">
              <label htmlFor="rs-address">Address</label>
              <div className="rd-input-wrap">
                <IconMapPin className="rd-input-icon" />
                <input
                  id="rs-address"
                  placeholder="Street, area"
                  value={form.addressLine}
                  onChange={(e) => setField('addressLine', e.target.value)}
                />
              </div>
            </div>
            <div className="rd-field">
              <label htmlFor="rs-city">City</label>
              <div className="rd-input-wrap">
                <IconMapPin className="rd-input-icon" />
                <input
                  id="rs-city"
                  placeholder="Bengaluru"
                  value={form.city}
                  onChange={(e) => setField('city', e.target.value)}
                />
              </div>
            </div>
          </div>

          {error && <p className="rd-error">{error}</p>}

          <button type="submit" className="rd-setup-submit" disabled={saving}>
            {saving ? 'Saving…' : (
              <>
                <IconCheck /> Create restaurant
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  )
}

function RatingSummary({ restaurantId }) {
  const [scores, setScores] = useState([])

  useEffect(() => {
    supabase
      .from('restaurant_ratings')
      .select('rating')
      .eq('restaurant_id', restaurantId)
      .then(({ data }) => setScores((data ?? []).map((r) => r.rating)))
  }, [restaurantId])

  if (scores.length === 0) return null
  const average = scores.reduce((sum, n) => sum + n, 0) / scores.length
  return (
    <span className="rd-open-pill rd-rating-pill">
      ★ {average.toFixed(1)} from {scores.length} {scores.length === 1 ? 'rating' : 'ratings'}
    </span>
  )
}

function OrdersTab({ restaurant }) {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [actingOrderId, setActingOrderId] = useState(null)
  const [view, setView] = useState('new')
  const [ratings, setRatings] = useState({})

  const fetchOrders = async () => {
    const { data } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('restaurant_id', restaurant.id)
      .order('placed_at', { ascending: false })
    setOrders(data ?? [])
    const { data: rated } = await supabase
      .from('restaurant_ratings')
      .select('order_id, rating, comment')
      .eq('restaurant_id', restaurant.id)
    setRatings(Object.fromEntries((rated ?? []).map((r) => [r.order_id, r])))
    setLoading(false)
  }

  const dispatchWithSupabase = async (order) => {
    const { data: candidates, error: candidateError } = await supabase.rpc('find_candidate_drivers', {
      p_restaurant_id: order.restaurant_id,
    })
    if (candidateError) return { ok: false, reason: candidateError.message }
    const candidate = candidates?.find((item) => Number(item.active_orders ?? 0) === 0)
    if (!candidate) return { ok: false, reason: 'No online delivery partners are available yet.' }

    const { error: offerError } = await supabase.rpc('offer_order_to_driver', {
      p_order_id: order.id,
      p_driver_id: candidate.driver_id,
    })
    return offerError ? { ok: false, reason: offerError.message } : { ok: true }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchOrders()

    const channel = supabase
      .channel(`orders-${restaurant.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${restaurant.id}` },
        fetchOrders,
      )
      .subscribe()

    // Realtime is preferred; polling keeps the order board live if the
    // project has not enabled Realtime for this table yet.
    const polling = setInterval(fetchOrders, 5000)

    return () => {
      clearInterval(polling)
      supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant.id])

  const act = async (order, next, needsReason) => {
    if (actingOrderId) return
    let rejection_reason
    if (needsReason) {
      rejection_reason = window.prompt('Reason for rejecting this order:')
      if (!rejection_reason) return
    }
    setActingOrderId(order.id)
    const { error } = await supabase
      .from('orders')
      .update({ status: next, ...(rejection_reason && { rejection_reason }) })
      .eq('id', order.id)
    if (error) {
      setActingOrderId(null)
      window.alert(error.message)
      return
    }

    // Update the visible card immediately. Realtime is still subscribed below,
    // but the UI should not depend on that event arriving before it reflects
    // the successful action.
    setOrders((current) =>
      current.map((item) =>
        item.id === order.id ? { ...item, status: next, ...(rejection_reason && { rejection_reason }) } : item,
      ),
    )

    if (next === 'READY') {
      // Kicks off the auto driver-assignment engine on the backend. Fire
      // and forget — if the backend is down the order just waits at READY
      // until a restart, it doesn't block the restaurant's own flow.
      try {
        const response = await fetch(`${import.meta.env.VITE_BACKEND_URL}/orders/${order.id}/ready`, {
          method: 'POST',
        })
        if (!response.ok) {
          const fallback = await dispatchWithSupabase(order)
          if (!fallback.ok) {
            window.alert(`Order is ready, but driver dispatch could not start: ${fallback.reason}`)
          }
        }
      } catch {
        const fallback = await dispatchWithSupabase(order)
        if (!fallback.ok) {
          window.alert(`Order is ready, but driver dispatch is offline: ${fallback.reason}`)
        }
      }
    }
    setActingOrderId(null)
    fetchOrders()
  }

  if (loading) return <p className="rd-empty">Loading orders…</p>
  if (orders.length === 0) return <p className="rd-empty">No orders yet.</p>

  const inView = (v) => orders.filter((o) => v.statuses.includes(o.status))
  const visible = inView(ORDER_VIEWS.find((v) => v.id === view))

  return (
    <div className="rd-orders">
      <div className="rd-views">
        {ORDER_VIEWS.map((v) => (
          <button key={v.id} type="button" className={view === v.id ? 'active' : ''} aria-pressed={view === v.id} onClick={() => setView(v.id)}>
            <strong>{inView(v).length}</strong>
            {v.label}
          </button>
        ))}
      </div>
      {visible.length === 0 && <p className="rd-empty">No orders here right now.</p>}
      {visible.map((order) => (
        <div key={order.id} className="rd-card rd-order">
          <div className="rd-order-head">
            <span>Order #{order.id.slice(0, 8)}</span>
            <span className={`rd-status rd-status-${order.status.toLowerCase()}`}>
              {STATUS_LABELS[order.status] ?? order.status}
            </span>
          </div>

          <ul className="rd-order-items">
            {order.order_items.map((item) => (
              <li key={item.id}>
                {item.quantity} × {item.item_name}
                {item.options?.length > 0 && (
                  <small className="rd-order-options"> ({item.options.map((o) => o.name).join(', ')})</small>
                )}
                <span>₹{(item.unit_price * item.quantity).toFixed(2)}</span>
              </li>
            ))}
          </ul>

          {order.special_instructions && (
            <p className="rd-order-note">
              <strong>Customer note:</strong> {order.special_instructions}
            </p>
          )}

          {ratings[order.id] && (
            <p className="rd-order-note">
              <strong>Customer rating:</strong> {'★'.repeat(ratings[order.id].rating)}
              {'☆'.repeat(5 - ratings[order.id].rating)}
              {ratings[order.id].comment && ` "${ratings[order.id].comment}"`}
            </p>
          )}

          <div className="rd-order-foot">
            <strong>Total ₹{order.total}</strong>
            <div className="rd-order-actions">
              {(STATUS_ACTIONS[order.status] ?? []).map((action) => (
                <button
                  key={action.label}
                  type="button"
                  className={`rd-btn ${action.needsReason ? 'rd-btn-danger' : 'rd-btn-primary'}`}
                  onClick={() => act(order, action.next, action.needsReason)}
                  disabled={actingOrderId === order.id}
                >
                  {actingOrderId === order.id ? 'Updating…' : action.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function MenuTab({ restaurant }) {
  const [categories, setCategories] = useState([])
  const [items, setItems] = useState([])
  const [newCategory, setNewCategory] = useState('')
  const [form, setForm] = useState({ name: '', price: '', categoryId: '', isVeg: true, imageFile: null, description: '' })
  const [savingImage, setSavingImage] = useState(false)
  const [imageError, setImageError] = useState('')

  const load = async () => {
    const [{ data: cats }, { data: menuItems }] = await Promise.all([
      supabase.from('menu_categories').select('*').eq('restaurant_id', restaurant.id).order('display_order'),
      supabase.from('menu_items').select('*').eq('restaurant_id', restaurant.id).order('display_order'),
    ])
    setCategories(cats ?? [])
    setItems(menuItems ?? [])
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant.id])

  const addCategory = async (e) => {
    e.preventDefault()
    if (!newCategory.trim()) return
    await supabase.from('menu_categories').insert({ restaurant_id: restaurant.id, name: newCategory })
    setNewCategory('')
    load()
  }

  const deleteCategory = async (id) => {
    await supabase.from('menu_categories').delete().eq('id', id)
    load()
  }

  const addItem = async (e) => {
    e.preventDefault()
    if (!form.name.trim() || !form.price) return
    setSavingImage(true)
    setImageError('')
    const { url, error: uploadError } = await uploadPartnerImage(
      form.imageFile,
      restaurant.owner_id,
      `menu/${restaurant.id}`,
    )
    if (uploadError) {
      setSavingImage(false)
      setImageError(uploadError.message)
      return
    }
    const { error: insertError } = await supabase.from('menu_items').insert({
      restaurant_id: restaurant.id,
      category_id: form.categoryId || null,
      name: form.name,
      price: Number(form.price),
      is_veg: form.isVeg,
      image_url: url || form.imageUrl || null,
      description: form.description.trim() || null,
    })
    setSavingImage(false)
    if (insertError) {
      setImageError(insertError.message)
      return
    }
    setForm({ name: '', price: '', categoryId: '', isVeg: true, imageFile: null, description: '', imageUrl: '' })
    load()
  }

  const renameCategory = async (category, name) => {
    if (!name.trim() || name.trim() === category.name) return
    await supabase.from('menu_categories').update({ name: name.trim() }).eq('id', category.id)
    load()
  }

  const toggleAvailable = async (item) => {
    await supabase.from('menu_items').update({ is_available: !item.is_available }).eq('id', item.id)
    load()
  }

  const deleteItem = async (id) => {
    await supabase.from('menu_items').delete().eq('id', id)
    load()
  }

  const itemsFor = (categoryId) => items.filter((i) => i.category_id === categoryId)
  const uncategorized = items.filter((i) => !i.category_id)

  return (
    <div className="rd-menu">
      <div className="rd-card">
        <h2>Categories</h2>
        <form className="rd-inline-form" onSubmit={addCategory}>
          <input
            placeholder="e.g. Starters"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
          />
          <button type="submit" className="rd-btn rd-btn-primary">
            Add
          </button>
        </form>
        <div className="rd-chip-row">
          {categories.map((c) => (
            <span key={c.id} className="rd-chip">
              <input
                aria-label={`Rename ${c.name}`}
                title="Click to rename"
                defaultValue={c.name}
                size={Math.max(4, c.name.length)}
                style={{ border: 0, background: 'transparent', font: 'inherit', color: 'inherit', padding: 0 }}
                onBlur={(e) => {
                  if (!e.target.value.trim()) e.target.value = c.name
                  renameCategory(c, e.target.value)
                }}
                onKeyDown={(e) => e.key === 'Enter' && e.target.blur()}
              />
              <button type="button" onClick={() => deleteCategory(c.id)}>
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      <MenuScan restaurant={restaurant} categories={categories} items={items} onAdded={load} />

      <div className="rd-card">
        <h2>Add menu item</h2>
        <form className="rd-item-form" onSubmit={addItem}>
          <input
            placeholder="Item name"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="Price"
            value={form.price}
            onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
          />
          <select
            value={form.categoryId}
            onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
          >
            <option value="">Uncategorized</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <label className="rd-checkbox">
            <input
              type="checkbox"
              checked={form.isVeg}
              onChange={(e) => setForm((f) => ({ ...f, isVeg: e.target.checked }))}
            />
            Veg
          </label>
          <label className="rd-file-field">
            Food photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setForm((f) => ({ ...f, imageFile: e.target.files?.[0] ?? null }))}
            />
            <small>{form.imageFile ? form.imageFile.name : 'JPG, PNG or WebP · max 5 MB'}</small>
          </label>
          {imageError && <p className="rd-error">{imageError}</p>}
          <ItemHelpers form={form} setForm={setForm} categories={categories} />
          <button type="submit" className="rd-btn rd-btn-primary" disabled={savingImage}>
            {savingImage ? 'Uploading…' : 'Add item'}
          </button>
        </form>
      </div>

      {categories.map((c) => (
        <MenuList key={c.id} title={c.name} items={itemsFor(c.id)} onToggle={toggleAvailable} onDelete={deleteItem} categories={categories} restaurant={restaurant} onSaved={load} />
      ))}
      {uncategorized.length > 0 && (
        <MenuList title="Uncategorized" items={uncategorized} onToggle={toggleAvailable} onDelete={deleteItem} categories={categories} restaurant={restaurant} onSaved={load} />
      )}
    </div>
  )
}

function MenuList({ title, items, onToggle, onDelete, categories, restaurant, onSaved }) {
  const [editingId, setEditingId] = useState(null)
  const [changingId, setChangingId] = useState(null)
  if (items.length === 0) return null
  return (
    <div className="rd-card">
      <h2>{title}</h2>
      <ul className="rd-menu-list">
        {items.map((item) => (
          <li key={item.id}>
            <div className="rd-item-thumb">
              <FoodArt name={item.name} src={item.image_url} />
            </div>
            <span className="rd-item-name">
              <i className={`rd-veg-dot ${item.is_veg ? 'veg' : 'nonveg'}`} aria-hidden="true" />
              {item.name}
            </span>
            <span className="rd-item-price">₹{item.price}</span>
            <label className="rd-switch">
              <input
                type="checkbox"
                checked={item.is_available}
                onChange={() => onToggle(item)}
              />
              {item.is_available ? 'Available' : 'Unavailable'}
            </label>
            <button
              type="button"
              className="rd-btn rd-btn-sm"
              onClick={() => setChangingId(changingId === item.id ? null : item.id)}
            >
              {changingId === item.id ? 'Close' : 'Edit'}
            </button>
            <button
              type="button"
              className="rd-btn rd-btn-sm"
              onClick={() => setEditingId(editingId === item.id ? null : item.id)}
            >
              {editingId === item.id ? 'Close' : 'Customise'}
            </button>
            <button type="button" className="rd-btn rd-btn-danger rd-btn-sm" onClick={() => onDelete(item.id)}>
              Delete
            </button>
            {changingId === item.id && (
              <ItemEditor
                item={item}
                categories={categories}
                restaurant={restaurant}
                onCancel={() => setChangingId(null)}
                onSaved={() => {
                  setChangingId(null)
                  onSaved()
                }}
              />
            )}
            {editingId === item.id && <OptionsEditor item={item} />}
          </li>
        ))}
      </ul>
    </div>
  )
}

function OptionsEditor({ item }) {
  const [groups, setGroups] = useState([])
  const [error, setError] = useState('')
  const [groupForm, setGroupForm] = useState({ name: '', kind: 'single', required: true, max: 2 })

  const load = async () => {
    const { data } = await supabase
      .from('menu_option_groups')
      .select('*, menu_options(*)')
      .eq('menu_item_id', item.id)
      .order('display_order')
    setGroups(
      (data ?? []).map((g) => ({
        ...g,
        menu_options: [...(g.menu_options ?? [])].sort((a, b) => a.display_order - b.display_order),
      })),
    )
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id])

  const run = async (query) => {
    const { error: err } = await query
    setError(err ? err.message : '')
    load()
  }

  const addGroup = (e) => {
    e.preventDefault()
    if (!groupForm.name.trim()) return
    // "single" = pick exactly one (a variant like Size); "multi" = add-ons.
    const single = groupForm.kind === 'single'
    run(
      supabase.from('menu_option_groups').insert({
        menu_item_id: item.id,
        name: groupForm.name.trim(),
        min_select: single && groupForm.required ? 1 : 0,
        max_select: single ? 1 : Math.max(1, Number(groupForm.max) || 1),
        display_order: groups.length,
      }),
    )
    setGroupForm({ name: '', kind: 'single', required: true, max: 2 })
  }

  const addOption = (group, name, price) =>
    run(
      supabase.from('menu_options').insert({
        group_id: group.id,
        name,
        price_delta: Number(price) || 0,
        display_order: group.menu_options.length,
      }),
    )

  return (
    <div className="rd-options-editor">
      {error && <p className="rd-error">{error}</p>}

      {groups.map((group) => (
        <div key={group.id} className="rd-option-group">
          <div className="rd-option-group-head">
            <strong>{group.name}</strong>
            <small>
              {group.min_select >= 1 ? 'Required' : 'Optional'}
              {group.max_select > 1 ? ` · up to ${group.max_select}` : ' · pick one'}
            </small>
            <button
              type="button"
              className="rd-btn rd-btn-danger rd-btn-sm"
              onClick={() => run(supabase.from('menu_option_groups').delete().eq('id', group.id))}
            >
              Remove group
            </button>
          </div>
          <ul>
            {group.menu_options.map((o) => (
              <li key={o.id}>
                <span>{o.name}</span>
                <span>{Number(o.price_delta) > 0 ? `+₹${Number(o.price_delta)}` : 'Free'}</span>
                <label className="rd-switch">
                  <input
                    type="checkbox"
                    checked={o.is_available}
                    onChange={() => run(supabase.from('menu_options').update({ is_available: !o.is_available }).eq('id', o.id))}
                  />
                  {o.is_available ? 'Available' : 'Unavailable'}
                </label>
                <button
                  type="button"
                  className="rd-btn rd-btn-danger rd-btn-sm"
                  onClick={() => run(supabase.from('menu_options').delete().eq('id', o.id))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <NewOptionForm onAdd={(name, price) => addOption(group, name, price)} />
        </div>
      ))}

      <form className="rd-inline-form" onSubmit={addGroup}>
        <input
          placeholder="New group, e.g. Size or Extras"
          value={groupForm.name}
          onChange={(e) => setGroupForm((f) => ({ ...f, name: e.target.value }))}
        />
        <select value={groupForm.kind} onChange={(e) => setGroupForm((f) => ({ ...f, kind: e.target.value }))}>
          <option value="single">Pick one (variant)</option>
          <option value="multi">Pick many (add-ons)</option>
        </select>
        {groupForm.kind === 'single' ? (
          <label className="rd-checkbox">
            <input
              type="checkbox"
              checked={groupForm.required}
              onChange={(e) => setGroupForm((f) => ({ ...f, required: e.target.checked }))}
            />
            Required
          </label>
        ) : (
          <input
            type="number"
            min="1"
            aria-label="Max choices"
            value={groupForm.max}
            onChange={(e) => setGroupForm((f) => ({ ...f, max: e.target.value }))}
          />
        )}
        <button type="submit" className="rd-btn rd-btn-primary">
          Add group
        </button>
      </form>
    </div>
  )
}

function NewOptionForm({ onAdd }) {
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const submit = (e) => {
    e.preventDefault()
    if (!name.trim()) return
    onAdd(name.trim(), price)
    setName('')
    setPrice('')
  }
  return (
    <form className="rd-inline-form" onSubmit={submit}>
      <input placeholder="Option, e.g. Full" value={name} onChange={(e) => setName(e.target.value)} />
      <input
        type="number"
        min="0"
        step="0.01"
        placeholder="Extra ₹"
        value={price}
        onChange={(e) => setPrice(e.target.value)}
      />
      <button type="submit" className="rd-btn rd-btn-sm">
        Add option
      </button>
    </form>
  )
}

function SettingsTab({ restaurant, onUpdated }) {
  const [form, setForm] = useState({
    name: restaurant.name,
    description: restaurant.description ?? '',
    addressLine: restaurant.address_line,
    city: restaurant.city,
    avgPrepMinutes: restaurant.avg_prep_minutes,
    coverFile: null,
  })
  const [saving, setSaving] = useState(false)
  const [imageError, setImageError] = useState('')

  const save = async (e) => {
    e.preventDefault()
    setSaving(true)
    setImageError('')
    const { url, error: uploadError } = await uploadPartnerImage(form.coverFile, restaurant.owner_id, `covers/${restaurant.id}`)
    if (uploadError) {
      setSaving(false)
      setImageError(uploadError.message)
      return
    }
    const { data } = await supabase
      .from('restaurants')
      .update({
        name: form.name,
        description: form.description,
        address_line: form.addressLine,
        city: form.city,
        avg_prep_minutes: Number(form.avgPrepMinutes),
        ...(url ? { cover_image_url: url } : {}),
      })
      .eq('id', restaurant.id)
      .select()
      .single()
    setSaving(false)
    if (data) onUpdated(data)
  }

  const toggleOpen = async () => {
    const { data } = await supabase
      .from('restaurants')
      .update({ is_open: !restaurant.is_open })
      .eq('id', restaurant.id)
      .select()
      .single()
    if (data) onUpdated(data)
  }

  return (
    <div className="rd-card rd-settings">
      <div className="rd-order-head">
        <h2>Restaurant settings</h2>
        <button type="button" className="rd-btn rd-btn-secondary" onClick={toggleOpen}>
          {restaurant.is_open ? 'Close for orders' : 'Open for orders'}
        </button>
      </div>

      <form onSubmit={save}>
        <label>
          Name
          <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        </label>
        <label>
          Description
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
        </label>
        <label>
          Address
          <input
            value={form.addressLine}
            onChange={(e) => setForm((f) => ({ ...f, addressLine: e.target.value }))}
          />
        </label>
        <label>
          City
          <input value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
        </label>
        <label>
          Restaurant cover image
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setForm((f) => ({ ...f, coverFile: e.target.files?.[0] ?? null }))}
          />
          <small>{form.coverFile ? form.coverFile.name : 'JPG, PNG or WebP · max 5 MB'}</small>
        </label>
        {imageError && <p className="rd-error">{imageError}</p>}
        <label>
          Avg. prep time (minutes)
          <input
            type="number"
            min="1"
            value={form.avgPrepMinutes}
            onChange={(e) => setForm((f) => ({ ...f, avgPrepMinutes: e.target.value }))}
          />
        </label>
        <button type="submit" className="rd-btn rd-btn-primary" disabled={saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </form>
    </div>
  )
}
