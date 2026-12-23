import { describe, expect, it } from 'vitest'
import { isCompleteOtp, sanitizeOtp } from './otp'

describe('sanitizeOtp', () => {
  it('keeps digits only and caps at 4', () => {
    expect(sanitizeOtp('12a3-4')).toBe('1234')
    expect(sanitizeOtp('123456')).toBe('1234')
    expect(sanitizeOtp('  ')).toBe('')
    expect(sanitizeOtp(null)).toBe('')
  })
})

describe('isCompleteOtp', () => {
  it('needs exactly 4 digits', () => {
    expect(isCompleteOtp('1234')).toBe(true)
    expect(isCompleteOtp('0007')).toBe(true)
    expect(isCompleteOtp('123')).toBe(false)
    expect(isCompleteOtp('')).toBe(false)
    expect(isCompleteOtp('12a4')).toBe(false)
  })
})
