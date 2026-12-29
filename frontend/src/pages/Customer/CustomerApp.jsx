import AiAssistant from './AiAssistant'
import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { supabase } from '../../utils/supabase'
import LocationPicker from '../../shared/LocationPicker'
import { CartProvider, useCart } from './CartContext'
import { BrandMark, IconBag, IconHome, IconOrders, IconPin, IconProfile } from './icons'
import RestaurantList from './RestaurantList'
import RestaurantMenu from './RestaurantMenu'
import Cart from './Cart'
import Checkout from './Checkout'
import OrderTracking from './OrderTracking'
import OrderHistory from './OrderHistory'
import Profile from './Profile'
import './CustomerDashboard.css'

export default function CustomerApp({ user, isAdmin }) {
  const [hasAddress, setHasAddress] = useState(null)
  const [deliverTo, setDeliverTo] = useState(null)

  useEffect(() => {
    supabase
      .from('customer_addresses')
      .select('label, city, is_default')
      .eq('customer_id', user.id)
      .order('is_default', { ascending: false })
      .limit(1)
      .then(({ data }) => {
        setDeliverTo(data?.[0] ?? null)
        setHasAddress(Boolean(data?.length))
      })
  }, [user.id])

  if (hasAddress === null) return null
  if (!hasAddress) return <AddressGate user={user} onDone={() => setHasAddress(true)} />

  return (
    <CartProvider>
      <div className="cd-app">
        <TopNav isAdmin={isAdmin} deliverTo={deliverTo} />
        <main className="cd-main">
          <AiAssistant />
          <Routes>
            <Route path="/" element={<RestaurantList user={user} />} />
            <Route path="/restaurant/:id" element={<RestaurantMenu />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout user={user} />} />
            <Route path="/orders" element={<OrderHistory user={user} />} />
            <Route path="/orders/:id/track" element={<OrderTracking />} />
            <Route path="/profile" element={<Profile user={user} />} />
          </Routes>
        </main>
      </div>
    </CartProvider>
  )
}

function CartLink({ className }) {
  const { itemCount } = useCart()
  return (
    <Link to="/cart" className={className} aria-label={itemCount > 0 ? `Cart, ${itemCount} items` : 'Cart'}>
      <IconBag />
      {itemCount > 0 && <span className="cd-cart-count">{itemCount}</span>}
    </Link>
  )
}

function TopNav({ isAdmin, deliverTo }) {
  return (
    <>
      <header className="cd-topnav">
        <Link to="/" className="cd-brand">
          <BrandMark />
          Tiffin
        </Link>
        {deliverTo && (
          <Link to="/profile" className="cd-location" title="Change delivery address">
            <IconPin width={16} height={16} />
            <span>
              <b>{deliverTo.label}</b> {deliverTo.city}
            </span>
          </Link>
        )}
        <nav aria-label="Main">
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/orders">Orders</NavLink>
          <NavLink to="/profile">Profile</NavLink>
          {isAdmin && <Link to="/admin">Admin</Link>}
        </nav>
        <CartLink className="cd-cart-link" />
      </header>

      <nav className="cd-tabbar" aria-label="Main">
        <NavLink to="/" end>
          <IconHome />
          Home
        </NavLink>
        <NavLink to="/orders">
          <IconOrders />
          Orders
        </NavLink>
        <NavLink to="/profile">
          <IconProfile />
          Profile
        </NavLink>
        <NavLink to="/cart">
          <CartLinkIcon />
          Cart
        </NavLink>
      </nav>
    </>
  )
}

function CartLinkIcon() {
  const { itemCount } = useCart()
  return (
    <span className="cd-tab-icon">
      <IconBag />
      {itemCount > 0 && <span className="cd-cart-count">{itemCount}</span>}
    </span>
  )
}

function AddressGate({ user, onDone }) {
  const [form, setForm] = useState({ label: 'Home', addressLine: '', city: '', lat: null, lng: null })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const save = async (e) => {
    e.preventDefault()
    if (!form.addressLine.trim() || !form.city.trim() || form.lat == null) {
      setError('Add an address, city, and drop a pin on the map.')
      return
    }
    setSaving(true)
    const { error: insertError } = await supabase.from('customer_addresses').insert({
      customer_id: user.id,
      label: form.label,
      address_line: form.addressLine,
      city: form.city,
      lat: form.lat,
      lng: form.lng,
      is_default: true,
    })
    setSaving(false)
    if (insertError) {
      setError(insertError.message)
      return
    }
    onDone()
  }

  return (
    <div className="cd-app cd-address-gate">
      <div className="cd-card cd-gate-card">
        <h1>Where should we deliver?</h1>
        <p>Add your delivery address to start ordering.</p>
        <form onSubmit={save}>
          <div className="cd-field-row">
            <input
              placeholder="Label (Home, Work…)"
              value={form.label}
              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
            />
            <input
              placeholder="City"
              value={form.city}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
            />
          </div>
          <input
            placeholder="Address line"
            value={form.addressLine}
            onChange={(e) => setForm((f) => ({ ...f, addressLine: e.target.value }))}
          />
          <LocationPicker lat={form.lat} lng={form.lng} onChange={(lat, lng) => setForm((f) => ({ ...f, lat, lng }))} />
          {error && <p className="cd-error">{error}</p>}
          <div className="cd-gate-actions">
            <button type="button" className="cd-btn cd-btn-secondary" onClick={onDone}>
              Skip for now
            </button>
            <button type="submit" className="cd-btn cd-btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save address'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
