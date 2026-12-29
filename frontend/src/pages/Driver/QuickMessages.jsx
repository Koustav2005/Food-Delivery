import { useState } from 'react'
import { orderMessages } from '../../lib/orderMessages'

// The text for each key lives in backend/src/orderMessages.js.
const MESSAGES = [
  ['on_way', 'On my way'],
  ['late', 'Running late'],
  ['outside', "I'm outside"],
]

/** One-tap messages that appear on the customer's tracking page. */
export default function QuickMessages({ orderId }) {
  const [status, setStatus] = useState({ text: '', failed: false })
  const [sending, setSending] = useState(false)

  const send = async (key, label) => {
    setSending(true)
    try {
      await orderMessages(orderId, key)
      setStatus({ text: `Sent "${label}" to the customer.`, failed: false })
    } catch (e) {
      setStatus({ text: e.message, failed: true })
    }
    setSending(false)
  }

  return (
    <div className="mt-3">
      <p className="m-0 mb-1.5 text-xs text-slate-500">Message the customer</p>
      <div className="flex flex-wrap gap-2">
        {MESSAGES.map(([key, label]) => (
          <button key={key} type="button" disabled={sending} onClick={() => send(key, label)} className="rounded-full border border-solid border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">
            {label}
          </button>
        ))}
      </div>
      <p role="status" className={`m-0 mt-2 text-xs ${status.failed ? 'text-red-600' : 'text-emerald-700'}`}>{status.text}</p>
    </div>
  )
}
