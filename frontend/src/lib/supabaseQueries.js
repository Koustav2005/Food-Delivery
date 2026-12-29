import { supabase } from '../utils/supabase'

// All Supabase reads/writes for the driver portal live here so screens stay
// presentation-only. Every function returns whatever shape the underlying
// supabase-js call returns ({ data, error, ... }) -- callers handle errors.

// ============================================================
// Profile: driver row, KYC documents, bank account
// ============================================================

export function getDriver(driverId) {
  return supabase.from('drivers').select('*').eq('id', driverId).single()
}

export function getDriverDocuments(driverId) {
  return supabase
    .from('driver_documents')
    .select('*')
    .eq('driver_id', driverId)
    .order('uploaded_at', { ascending: false })
}

export function getDriverBankAccount(driverId) {
  return supabase.from('driver_bank_accounts').select('*').eq('driver_id', driverId).maybeSingle()
}

export function upsertDriverBankAccount(driverId, fields) {
  return supabase
    .from('driver_bank_accounts')
    .upsert({ driver_id: driverId, ...fields }, { onConflict: 'driver_id' })
    .select()
    .single()
}

// ============================================================
// Go online / offline + live location
// ============================================================

export function getOpenSession(driverId) {
  return supabase
    .from('driver_online_sessions')
    .select('*')
    .eq('driver_id', driverId)
    .is('ended_at', null)
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle()
}

export async function goOnline(driverId) {
  const { data: session, error: sessionError } = await supabase
    .from('driver_online_sessions')
    .insert({ driver_id: driverId })
    .select()
    .single()
  if (sessionError) return { data: null, error: sessionError }

  const { error: driverError } = await supabase
    .from('drivers')
    .update({ is_online: true })
    .eq('id', driverId)
  if (driverError) return { data: null, error: driverError }

  return { data: session, error: null }
}

export async function goOffline(driverId, sessionId) {
  if (sessionId) {
    const { error: sessionError } = await supabase
      .from('driver_online_sessions')
      .update({ ended_at: new Date().toISOString() })
      .eq('id', sessionId)
    if (sessionError) return { error: sessionError }
  }

  const { error: driverError } = await supabase
    .from('drivers')
    .update({ is_online: false })
    .eq('id', driverId)
  return { error: driverError }
}

export function updateDriverLocation(driverId, lat, lng) {
  return supabase
    .from('drivers')
    .update({ current_lat: lat, current_lng: lng, last_location_at: new Date().toISOString() })
    .eq('id', driverId)
}

// ============================================================
// Incoming offers
// ============================================================

const OFFER_SELECT = '*, order:orders(*, restaurant:restaurants(name, address_line, city, lat, lng))'

export function getPendingOffer(driverId) {
  return supabase
    .from('order_assignment_offers')
    .select(OFFER_SELECT)
    .eq('driver_id', driverId)
    .eq('status', 'OFFERED')
    .order('offered_at', { ascending: false })
    .limit(1)
    .maybeSingle()
}

export function subscribeToOffers(driverId, onChange) {
  const channel = supabase
    // Unique name: removeChannel is async, so a quick resubscribe would
    // otherwise get the old, already-subscribed channel back and throw.
    .channel(`driver-offers-${driverId}-${Date.now()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'order_assignment_offers', filter: `driver_id=eq.${driverId}` },
      onChange,
    )
    .subscribe()
  return () => supabase.removeChannel(channel)
}

export async function acceptOffer(offer) {
  // Claim the offer only if it is still open: it may have expired meanwhile.
  const { data: claimed, error: offerError } = await supabase
    .from('order_assignment_offers')
    .update({ status: 'ACCEPTED', responded_at: new Date().toISOString() })
    .eq('id', offer.id)
    .eq('status', 'OFFERED')
    .select('id')
    .maybeSingle()
  if (offerError) return { error: offerError }
  if (!claimed) return { error: new Error('This offer is no longer available.') }

  const { data: assignedOrder, error: orderError } = await supabase
    .from('orders')
    .update({ status: 'DRIVER_ASSIGNED', driver_id: offer.driver_id })
    .eq('id', offer.order_id)
    .eq('status', 'READY')
    .select('id, status, driver_id')
    .maybeSingle()

  if (orderError || !assignedOrder) {
    // Don't leave an accepted offer behind for an order we didn't get.
    await supabase.from('order_assignment_offers').update({ status: 'EXPIRED' }).eq('id', offer.id)
    return { error: orderError ?? new Error('This order is no longer waiting for a driver.') }
  }
  return { error: null, order: assignedOrder }
}

export function rejectOffer(offerId) {
  return supabase
    .from('order_assignment_offers')
    .update({ status: 'REJECTED', responded_at: new Date().toISOString() })
    .eq('id', offerId)
}

// ============================================================
// Active delivery
// ============================================================

const ACTIVE_ORDER_SELECT = `
  *,
  restaurant:restaurants(name, address_line, city, lat, lng),
  address:customer_addresses(label, address_line, city, lat, lng),
  customer:customers(full_name, phone),
  items:order_items(*)
`

export function getActiveOrder(driverId) {
  return supabase
    .from('orders')
    .select(ACTIVE_ORDER_SELECT)
    .eq('driver_id', driverId)
    .in('status', ['DRIVER_ASSIGNED', 'PICKED_UP'])
    .order('placed_at', { ascending: false })
    .limit(1)
    .maybeSingle()
}

export function subscribeToDriverOrders(driverId, onChange) {
  const channel = supabase
    .channel(`driver-orders-${driverId}-${Date.now()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'orders', filter: `driver_id=eq.${driverId}` },
      onChange,
    )
    .subscribe()
  return () => supabase.removeChannel(channel)
}

export function markPickedUp(orderId) {
  return supabase.from('orders').update({ status: 'PICKED_UP' }).eq('id', orderId)
}

// Delivery needs the customer's 4-digit code. This calls the complete_delivery()
// SQL function (migration 0013), the only path allowed to set DELIVERED.
// Resolves to { ok, reason?, attempts_left?, locked? }.
export async function completeDelivery(orderId, otp) {
  const { data, error } = await supabase.rpc('complete_delivery', { p_order_id: orderId, p_otp: otp })
  if (error) return { ok: false, reason: error.message }
  return data
}

// ============================================================
// Order status stepper
// ============================================================

export function getOrderStatusHistory(orderId) {
  return supabase
    .from('order_status_history')
    .select('*')
    .eq('order_id', orderId)
    .order('changed_at', { ascending: true })
}

export function subscribeToOrderStatusHistory(orderId, onChange) {
  const channel = supabase
    .channel(`order-history-${orderId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'order_status_history', filter: `order_id=eq.${orderId}` },
      onChange,
    )
    .subscribe()
  return () => supabase.removeChannel(channel)
}

// ============================================================
// Earnings
// ============================================================

export function getDriverPayouts(driverId) {
  return supabase
    .from('driver_payouts')
    .select(
      '*, order:orders(id, total, delivery_fee, placed_at, delivered_at, restaurant:restaurants(name))',
    )
    .eq('driver_id', driverId)
    .order('created_at', { ascending: false })
}

// ============================================================
// History
// ============================================================

const HISTORY_SELECT = `
  *,
  restaurant:restaurants(name, address_line, city),
  address:customer_addresses(label, address_line, city),
  items:order_items(*),
  driver_ratings(rating, comment)
`

export function getDriverHistory(driverId) {
  return supabase
    .from('orders')
    .select(HISTORY_SELECT)
    .eq('driver_id', driverId)
    .eq('status', 'DELIVERED')
    .order('delivered_at', { ascending: false })
}
