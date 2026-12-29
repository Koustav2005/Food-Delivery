// Every AI route needs a signed-in user of the right kind, and is rate limited:
// each call can cost money or use up the free quota.
const { supabaseAdmin } = require('../supabaseAdmin')

const WINDOW_MS = 60_000
const hits = new Map() // in memory: the backend runs as a single instance

function allow(key, limit, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS)
  if (recent.length >= limit) return false
  hits.set(key, [...recent, now])
  return true
}

const ROLE_LOOKUP = {
  customer: (id) => supabaseAdmin.from('customers').select('id').eq('id', id),
  driver: (id) => supabaseAdmin.from('drivers').select('id').eq('id', id),
  restaurant: (id) => supabaseAdmin.from('restaurants').select('*').eq('owner_id', id),
}

function requireRole(role, { perMinute = 30 } = {}) {
  return async (req, res, next) => {
    const token = req.headers.authorization?.replace(/^Bearer /, '')
    if (!token) return res.status(401).json({ reason: 'Please sign in.' })
    const { data, error } = await supabaseAdmin.auth.getUser(token)
    if (error || !data?.user) return res.status(401).json({ reason: 'Your session has expired. Sign in again.' })

    const { data: rows } = await ROLE_LOOKUP[role](data.user.id).limit(1)
    if (!rows?.length) return res.status(403).json({ reason: `This is only for ${role} accounts.` })
    if (!allow(`${data.user.id}:${req.route.path}`, perMinute)) {
      return res.status(429).json({ reason: 'Too many requests. Wait a minute and try again.' })
    }
    req.user = data.user
    if (role === 'restaurant') req.restaurant = rows[0]
    return next()
  }
}

module.exports = { requireRole, allow }
