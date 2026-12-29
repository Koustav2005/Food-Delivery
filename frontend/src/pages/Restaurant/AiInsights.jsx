import { useState } from 'react'
import { ai, useAi } from '../../lib/aiApi'
import '../../shared/ai.css'

function List({ title, items }) {
  if (!items?.length) return null
  return (
    <>
      <h3 style={{ margin: '14px 0 0', fontSize: 14 }}>{title}</h3>
      <ul className="ai-list">{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </>
  )
}

export default function AiInsights() {
  const [advice, setAdvice] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { data: plan } = useAi('/restaurant/forecast')
  const tomorrow = plan?.days[0]

  const ask = async () => {
    setBusy(true)
    setError('')
    try {
      setAdvice(await ai('/restaurant/advice'))
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  return (
    <div className="an-grid-cards">
      <section className="an-card">
        <h2>AI advisor</h2>
        <p className="an-note">Reads your last 30 days of orders and reviews.</p>
        {!advice && (
          <button type="button" className="ai-btn primary" style={{ marginTop: 12 }} onClick={ask} disabled={busy}>
            {busy ? 'Reading your numbers…' : 'Get advice'}
          </button>
        )}
        {error && <p className="ai-error" role="alert">{error}</p>}
        {advice && (
          <>
            <p className="ai-note" style={{ marginTop: 12 }}>{advice.headline}</p>
            <List title="What to do next" items={advice.actions} />
            <List title="Diners like" items={advice.praise} />
            <List title="Diners complain about" items={advice.complaints} />
          </>
        )}
      </section>

      <section className="an-card">
        <h2>Demand forecast</h2>
        {!plan?.weeks ? (
          <p className="an-none">Forecasts start after a week of orders.</p>
        ) : (
          <>
            <p className="an-note">Expected orders, from the same weekdays over {plan.weeks} {plan.weeks === 1 ? 'week' : 'weeks'}. An estimate, not a promise.</p>
            <ul className="ai-list">
              {plan.days.map((d) => (
                <li key={d.weekday}>{d.weekday}: about {d.orders} {d.orders === 1 ? 'order' : 'orders'}</li>
              ))}
            </ul>
            <List title={`Prepare for ${tomorrow.weekday}`} items={tomorrow.dishes.map((d) => `${d.quantity} × ${d.name}`)} />
          </>
        )}
      </section>
    </div>
  )
}
