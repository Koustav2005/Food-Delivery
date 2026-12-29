import { useState } from 'react'
import { ai } from '../../lib/aiApi'

const LANGUAGES = { Hindi: 'hi-IN', Bengali: 'bn-IN', Tamil: 'ta-IN', Telugu: 'te-IN', Kannada: 'kn-IN', Marathi: 'mr-IN', English: 'en-IN' }

/** The customer's note, which the rider can translate and hear while riding. */
export default function DeliveryNote({ order }) {
  const [language, setLanguage] = useState('Hindi')
  const [translated, setTranslated] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const translate = async () => {
    setBusy(true)
    setError('')
    try {
      const { translation } = await ai('/driver/note', { orderId: order.id, language })
      setTranslated({ text: translation, lang: LANGUAGES[language] })
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  // Speech is built into the browser; no service or key needed.
  const speak = () => {
    const words = new SpeechSynthesisUtterance(translated?.text ?? order.delivery_instructions)
    if (translated) words.lang = translated.lang
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(words)
  }

  return (
    <div className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-left text-sm text-amber-900">
      <p className="m-0">{order.delivery_instructions}</p>
      {translated && <p className="m-0 mt-1 font-semibold" lang={translated.lang}>{translated.text}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select aria-label="Translate to" className="rounded-md bg-white px-2 py-1" value={language} onChange={(e) => setLanguage(e.target.value)}>
          {Object.keys(LANGUAGES).map((name) => <option key={name}>{name}</option>)}
        </select>
        <button type="button" className="rounded-md bg-white px-3 py-1 font-semibold" onClick={translate} disabled={busy}>
          {busy ? 'Translating…' : 'Translate'}
        </button>
        {'speechSynthesis' in window && (
          <button type="button" className="rounded-md bg-white px-3 py-1 font-semibold" onClick={speak}>Read aloud</button>
        )}
      </div>
      {error && <p role="alert" className="m-0 mt-1 text-red-700">{error}</p>}
    </div>
  )
}
