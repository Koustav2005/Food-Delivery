import { useEffect, useState } from 'react'
import { orderMessages } from '../../lib/orderMessages'
import { socket } from '../../realtime/socket'

const time = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** What the delivery partner has sent, newest first. */
export default function RiderMessages({ orderId, name }) {
  const [messages, setMessages] = useState([])

  useEffect(() => {
    let active = true
    const load = () =>
      orderMessages(orderId).then(
        (list) => active && setMessages(list),
        () => {},
      )
    load()
    // Polling covers a nudge missed while the connection was down.
    const polling = setInterval(load, 10_000)
    socket.on('order:message', load)
    return () => {
      active = false
      clearInterval(polling)
      socket.off('order:message', load)
    }
  }, [orderId])

  return (
    <div aria-live="polite">
      {messages.length > 0 && (
        <section className="cd-card ot-messages">
          <h2>Messages from {name ?? 'your delivery partner'}</h2>
          <ul>
            {[...messages].reverse().map((m) => (
              <li key={m.sentAt}>
                <span>{m.text}</span>
                <time>{time(m.sentAt)}</time>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
