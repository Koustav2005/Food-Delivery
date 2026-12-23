// Delivery OTP input helpers.

export const OTP_LENGTH = 4

// Keep only digits and cap the length, so pasted "12 34" or "12a34" become "1234".
export function sanitizeOtp(input) {
  return String(input ?? '')
    .replace(/\D/g, '')
    .slice(0, OTP_LENGTH)
}

export function isCompleteOtp(value) {
  return /^\d+$/.test(value) && value.length === OTP_LENGTH
}
