// Calls the backend's AI routes as the signed-in user. The OpenRouter key stays on the server.
import { useEffect, useState } from 'react'
import { supabase } from '../utils/supabase'

const BASE = import.meta.env.VITE_BACKEND_URL ?? ''

export async function ai(path, body) {
  const { data } = await supabase.auth.getSession()
  const separator = path.includes('?') ? '&' : '?'
  let response
  try {
    response = await fetch(`${BASE}/ai${path}${separator}tz=${new Date().getTimezoneOffset()}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${data?.session?.access_token ?? ''}`,
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    })
  } catch {
    throw new Error("Couldn't reach the server.")
  }
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.reason ?? 'The request failed.')
  return result
}

/** Loads an AI route on mount. Failures leave `data` null: these are extras. */
export function useAi(path, body) {
  const [state, setState] = useState({ key: null, data: null, error: '' })
  const key = path && `${path}|${JSON.stringify(body ?? null)}`
  useEffect(() => {
    if (!path) return undefined
    let active = true
    ai(path, body).then(
      (data) => active && setState({ key, data, error: '' }),
      (e) => active && setState({ key, data: null, error: e.message }),
    )
    return () => {
      active = false
    }
    // `key` stands for both the path and the body.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state.key === key ? state : { data: null, error: '' }
}

/** Shrinks a photo before upload; phone photos are far larger than needed. */
export async function photoForAi(file) {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
  return { image: canvas.toDataURL('image/jpeg', 0.82).split(',')[1], mime: 'image/jpeg' }
}
