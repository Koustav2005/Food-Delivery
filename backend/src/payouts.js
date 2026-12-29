// Marks a delivery's payout as paid shortly after it is created. This only
// changes the status: no bank transfer is made.
const { supabaseAdmin } = require('./supabaseAdmin')

const PAY_AFTER_MS = 5_000
const CHECK_EVERY_MS = 3_000
// Older pending payouts are left as they are.
const RECENT_MS = 10 * 60_000

const scheduled = new Set()

const payDelay = (createdAt, now = Date.now()) => Math.max(0, Date.parse(createdAt) + PAY_AFTER_MS - now)

async function markPaid(id) {
  const { error } = await supabaseAdmin
    .from('driver_payouts')
    .update({ status: 'PAID', paid_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'PENDING')
  if (error) console.error('[payouts] failed to mark a payout paid', error.message)
  // On failure the next check picks it up again.
  scheduled.delete(id)
}

// The driver app completes deliveries directly in the database, so new payouts
// are found by looking. A check comes round before the 5 seconds are up, and
// the timer then fires on time.
async function schedulePayouts() {
  const { data, error } = await supabaseAdmin
    .from('driver_payouts')
    .select('id, created_at')
    .eq('status', 'PENDING')
    .gte('created_at', new Date(Date.now() - RECENT_MS).toISOString())
  if (error) return console.error('[payouts] failed to load pending payouts', error.message)
  for (const payout of data ?? []) {
    if (scheduled.has(payout.id)) continue
    scheduled.add(payout.id)
    setTimeout(() => markPaid(payout.id), payDelay(payout.created_at))
  }
}

function startPayoutLoop() {
  const tick = async () => {
    await schedulePayouts().catch((error) => console.error('[payouts] check failed', error.message))
    setTimeout(tick, CHECK_EVERY_MS)
  }
  tick()
}

module.exports = { startPayoutLoop, payDelay }
