import { describe, expect, it } from 'vitest'
import { deliveryEta, rideMinutes } from './tripEta'

const restaurant = { lat: 12.97, lng: 77.59 }
const address = { lat: 13.0, lng: 77.59 } // about 3.3 km north
const trip = { restaurant, address }

describe('rideMinutes', () => {
  it('is zero on arrival', () => {
    expect(rideMinutes(address, address)).toBe(0)
  })

  it('assumes a typical trip when a position is unknown', () => {
    expect(rideMinutes(null, address)).toBe(8)
  })
})

describe('deliveryEta', () => {
  it('counts down as the partner nears the customer', () => {
    const start = deliveryEta({ ...trip, status: 'PICKED_UP', rider: restaurant })
    const halfway = deliveryEta({ ...trip, status: 'PICKED_UP', rider: { lat: 12.985, lng: 77.59 } })
    expect(halfway).toBeLessThan(start)
    expect(deliveryEta({ ...trip, status: 'PICKED_UP', rider: address })).toBe(0)
  })

  it('includes the remaining prep time before pickup', () => {
    const placedAt = '2026-01-01T10:00:00Z'
    const at = (minutes) => Date.parse(placedAt) + minutes * 60000
    const args = { ...trip, status: 'PREPARING', placedAt, prepMinutes: 20 }
    expect(deliveryEta({ ...args, now: at(0) }) - deliveryEta({ ...args, now: at(15) })).toBe(15)
  })

  it('is null for finished orders', () => {
    expect(deliveryEta({ ...trip, status: 'DELIVERED' })).toBeNull()
  })
})
