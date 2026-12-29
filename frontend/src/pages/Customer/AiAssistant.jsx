import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Mic, Sparkles } from 'lucide-react'
import { ai } from '../../lib/aiApi'
import FoodArt from '../../shared/FoodArt'
import AddMeal from './AddMeal'
import '../../shared/ai.css'

const IDEAS = ['Something spicy under ₹250', 'A light veg dinner', 'Where is my order?']
// The browser's own speech recognition; not every browser has it.
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition

export function DishCard({ dish, note, onClick }) {
  return (
    <Link className="ai-pick" to={`/restaurant/${dish.restaurantId}`} onClick={onClick}>
      <span>
        <FoodArt name={dish.name} src={dish.image} />
      </span>
      <span>
        <strong>{dish.name}</strong>
        <small>₹{dish.price} at {dish.restaurant}</small>
        {note && <small>{note}</small>}
      </span>
    </Link>
  )
}

export default function AiAssistant() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef(null)

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [messages, busy, open])

  const send = async (question) => {
    const message = question.trim()
    if (!message || busy) return
    const history = messages.filter((m) => !m.failed).map(({ from, text: t }) => ({ from, text: t }))
    setMessages((prev) => [...prev, { from: 'me', text: message }])
    setText('')
    setBusy(true)
    try {
      const { reply, picks, options } = await ai('/assistant', { message, history })
      setMessages((prev) => [...prev, { from: 'ai', text: reply, picks, options }])
    } catch (e) {
      setMessages((prev) => [...prev, { from: 'ai', text: e.message, failed: true }])
    }
    setBusy(false)
  }

  const listen = () => {
    const recogniser = new Recognition()
    recogniser.lang = navigator.language
    recogniser.onresult = (e) => send(e.results[0][0].transcript)
    recogniser.start()
  }

  if (!open) {
    return (
      <button type="button" className="ai-fab" onClick={() => setOpen(true)}>
        <Sparkles size={18} aria-hidden="true" /> Ask Tiffin
      </button>
    )
  }

  return (
    <section className="ai-panel" aria-label="Ask Tiffin">
      <header>
        Ask Tiffin
        <button type="button" aria-label="Close" onClick={() => setOpen(false)}>×</button>
      </header>
      <div className="ai-log" aria-live="polite">
        <p className="ai-msg">Tell me what you feel like eating, your budget or your diet. AI can be wrong, and it does not know about allergens.</p>
        {messages.length === 0 && (
          <div className="ai-ideas">
            {IDEAS.map((idea) => (
              <button key={idea} type="button" className="ai-btn" onClick={() => send(idea)}>{idea}</button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} style={{ display: 'contents' }}>
            <p className={`ai-msg ${m.from === 'me' ? 'me' : ''}`}>{m.text}</p>
            {m.picks?.map((dish) => (
              <DishCard key={dish.id} dish={dish} onClick={() => setOpen(false)} />
            ))}
            {m.options?.map((option) => (
              <section key={option.restaurant} className="ai-option" aria-label={option.restaurant}>
                <h3>
                  {option.restaurant}
                  <span>₹{option.total}</span>
                </h3>
                {option.note && <small>{option.note}</small>}
                {option.picks.map((dish) => (
                  <DishCard key={dish.id} dish={dish} note={`Order ${dish.quantity}`} onClick={() => setOpen(false)} />
                ))}
                <AddMeal option={option} onViewCart={() => setOpen(false)} />
              </section>
            ))}
          </div>
        ))}
        {busy && <p className="ai-msg">Thinking…</p>}
        <span ref={end} />
      </div>
      <form
        className="ai-ask"
        onSubmit={(e) => {
          e.preventDefault()
          send(text)
        }}
      >
        <input aria-label="Your question" placeholder="What are you craving?" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
        {Recognition && (
          <button type="button" className="ai-btn" aria-label="Speak your question" onClick={listen}>
            <Mic size={16} aria-hidden="true" />
          </button>
        )}
        <button type="submit" className="ai-btn primary" disabled={busy || !text.trim()}>Send</button>
      </form>
    </section>
  )
}
