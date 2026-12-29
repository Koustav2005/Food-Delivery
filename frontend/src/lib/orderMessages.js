// The delivery partner's messages to the customer, through the backend.
import { supabase } from '../utils/supabase'

const BASE = import.meta.env.VITE_BACKEND_URL ?? ''

export async function orderMessages(orderId, key) {
  const { data } = await supabase.auth.getSession()
  let response
  try {
    response = await fetch(`${BASE}/orders/${orderId}/messages`, {
      method: key ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${data?.session?.access_token ?? ''}`,
        ...(key && { 'Content-Type': 'application/json' }),
      },
      body: key && JSON.stringify({ key }),
    })
  } catch {
    throw new Error("Couldn't reach the server.")
  }
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.reason ?? 'The message was not sent.')
  return result
}
