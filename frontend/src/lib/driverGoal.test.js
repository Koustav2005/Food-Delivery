import { describe, expect, it } from 'vitest'
import { dailyEarnings, goalProgress } from './driverGoal'

const now = new Date(2026, 11, 29, 15).getTime()
const paid = (amount, daysAgo = 0) => ({ amount: String(amount), created_at: new Date(now - daysAgo * 86_400_000).toISOString() })

describe('goalProgress', () => {
  it('counts only today and estimates the deliveries left', () => {
    expect(goalProgress([paid(60), paid(40), paid(500, 2)], 500, now)).toEqual({ earned: 100, left: 400, percent: 20, tripsLeft: 8 })
  })
  it('uses past deliveries for the estimate before the first one today', () => {
    expect(goalProgress([paid(50, 1)], 200, now).tripsLeft).toBe(4)
  })
  it('caps at the goal and gives no estimate without history', () => {
    expect(goalProgress([paid(900)], 500, now)).toMatchObject({ left: 0, percent: 100, tripsLeft: null })
    expect(goalProgress([], 500, now).tripsLeft).toBeNull()
  })
})

describe('dailyEarnings', () => {
  it('buckets the last seven days, oldest first', () => {
    const week = dailyEarnings([paid(60), paid(40), paid(30, 2), paid(99, 8)], 7, now)
    expect(week.map((d) => d.amount)).toEqual([0, 0, 0, 0, 30, 0, 100])
    expect(week[6].trips).toBe(2)
  })
})
