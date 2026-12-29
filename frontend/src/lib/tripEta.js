// Simulated arrival times, derived from where the delivery partner is on the
// map. As the simulated trip moves the marker, the minutes count down.
import { haversineKm } from './restaurantDiscovery'

const MINUTES_PER_KM = 60 / 25 // same city riding speed as the restaurant cards
const HANDOVER_MINUTES = 2
const ARRIVED_KM = 0.05
const DEFAULT_KM = 3

export function hasArrived(from, to) {
  const km = haversineKm(from, to)
  return km != null && km <= ARRIVED_KM
}

export function rideMinutes(from, to) {
  if (hasArrived(from, to)) return 0
  return Math.max(1, Math.ceil((haversineKm(from, to) ?? DEFAULT_KM) * MINUTES_PER_KM))
}

// Minutes until the food reaches the customer, or null once there is nothing to
// wait for (delivered, cancelled, rejected).
export function deliveryEta({ status, placedAt, prepMinutes = 20, rider, restaurant, address, now = Date.now() }) {
  const toCustomer = rideMinutes(restaurant, address)

  if (status === 'DRIVER_ASSIGNED') return rideMinutes(rider, restaurant) + HANDOVER_MINUTES + toCustomer
  if (status === 'PICKED_UP') return rideMinutes(rider ?? restaurant, address)
  if (status === 'READY') return HANDOVER_MINUTES + toCustomer
  if (['PLACED', 'RESTAURANT_ACCEPTED', 'PREPARING'].includes(status)) {
    const waited = Math.floor((now - Date.parse(placedAt)) / 60000) || 0
    const prepLeft = Math.max(1, Number(prepMinutes) - waited)
    return prepLeft + HANDOVER_MINUTES + toCustomer
  }
  return null
}

export function directionsUrl(place) {
  if (place?.lat == null || place?.lng == null) return null
  return `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}&travelmode=two-wheeler`
}
