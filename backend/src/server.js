require('dotenv').config()

const http = require('http')
const express = require('express')
const cors = require('cors')
const { Server } = require('socket.io')

const { createOrdersRouter } = require('./routes/orders')
const { createOffersRouter } = require('./routes/offers')
const { createAiRouter } = require('./routes/ai')
const { createMessagesRouter } = require('./routes/messages')
const { startDispatchLoop } = require('./assignment')
const { startPayoutLoop } = require('./payouts')

const app = express()
const server = http.createServer(app)

const frontendOrigins = (process.env.FRONTEND_ORIGINS || process.env.FRONTEND_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const corsOptions = {
  origin(origin, callback) {
    if (!origin || frontendOrigins.includes(origin)) return callback(null, true)
    return callback(new Error(`CORS blocked origin: ${origin}`))
  },
  credentials: true,
}

const io = new Server(server, {
  cors: corsOptions,
})

app.use(cors(corsOptions))
// Photos arrive as base64, so the AI routes accept larger bodies than the rest.
app.use('/ai', express.json({ limit: '3mb' }))
app.use(express.json())

app.get('/health', (_req, res) => res.json({ ok: true }))
app.use('/orders', createOrdersRouter(io))
app.use('/orders', createMessagesRouter(io))
app.use('/offers', createOffersRouter(io))
app.use('/ai', createAiRouter())

io.on('connection', (socket) => {
  socket.on('join:driver', (driverId) => socket.join(`driver:${driverId}`))
  socket.on('join:order', (orderId) => socket.join(`order:${orderId}`))
  socket.on('leave:order', (orderId) => socket.leave(`order:${orderId}`))
})

// `docker stop` sends SIGTERM: stop taking connections, let requests in flight
// finish, then exit. The timer covers connections that never close.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    setTimeout(() => process.exit(0), 5000).unref()
    io.close(() => process.exit(0))
  })
}

const port = process.env.PORT || 4000
server.listen(port,'0.0.0.0',() => {
  console.log(`[server] listening on :${port}, accepting requests from ${frontendOrigins.join(', ')}`)
  startPayoutLoop()
  // Give drivers' browsers a moment to reconnect and rejoin their
  // driver:<id> room after a restart before sending any offers.
  setTimeout(() => startDispatchLoop(io), 5000)
})
