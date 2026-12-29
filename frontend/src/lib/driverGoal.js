/** Progress towards today's earnings goal, from the driver's payout rows. */
export function goalProgress(payouts, goal, now = Date.now()) {
  const midnight = new Date(now).setHours(0, 0, 0, 0)
  const today = payouts.filter((p) => Date.parse(p.created_at) >= midnight)
  const sum = (rows) => rows.reduce((total, p) => total + Number(p.amount), 0)
  const earned = sum(today)
  // Today's average if there is one, otherwise the average of all past deliveries.
  const basis = today.length ? today : payouts
  const average = basis.length ? sum(basis) / basis.length : 0
  const left = Math.max(0, goal - earned)
  return {
    earned,
    left,
    percent: goal > 0 ? Math.min(100, Math.round((earned / goal) * 100)) : 0,
    tripsLeft: left > 0 && average > 0 ? Math.ceil(left / average) : null,
  }
}

/** Earnings for each of the last `days` days, oldest first. */
export function dailyEarnings(payouts, days = 7, now = Date.now()) {
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(now)
    day.setHours(0, 0, 0, 0)
    day.setDate(day.getDate() - (days - 1 - i))
    const rows = payouts.filter((p) => new Date(p.created_at).toDateString() === day.toDateString())
    return { date: day, amount: rows.reduce((sum, p) => sum + Number(p.amount), 0), trips: rows.length }
  })
}
