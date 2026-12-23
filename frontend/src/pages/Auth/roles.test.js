import { describe, expect, it } from 'vitest'
import { ROLES, VEHICLE_TYPES } from './roles'

describe('roles data', () => {
  it('defines exactly the customer, restaurant and driver roles', () => {
    expect(ROLES.map((r) => r.id)).toEqual(['customer', 'restaurant', 'driver'])
  })

  it('gives every role the fields AuthPage renders', () => {
    for (const role of ROLES) {
      expect(role.label).toEqual(expect.any(String))
      expect(role.headline).toEqual(expect.any(String))
      expect(role.subheadline).toEqual(expect.any(String))
      expect(Array.isArray(role.features)).toBe(true)
      expect(role.features.length).toBeGreaterThan(0)
      expect(Array.isArray(role.stats)).toBe(true)
      expect(role.stats.length).toBeGreaterThan(0)
      expect(Array.isArray(role.emoji)).toBe(true)
      expect(role.emoji.length).toBeGreaterThan(0)
    }
  })

  it('lists the vehicle types offered to drivers', () => {
    expect(VEHICLE_TYPES).toEqual(['Bicycle', 'Scooter', 'Motorbike', 'Car'])
  })
})
