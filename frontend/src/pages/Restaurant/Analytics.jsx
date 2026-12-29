import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../utils/supabase'
import { change, summarise, WEEKDAYS } from '../../lib/restaurantAnalytics'
import { AreaChart, BarList, ColumnChart, Donut, Heatmap } from './AnalyticsCharts'
import { COLORS } from './chartColors'
import AiInsights from './AiInsights'
import './Analytics.css'

const RANGES = [
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: 'All time', days: null },
]
const PAGE = 1000 // Supabase returns at most this many rows per request.

const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`
const day = (time) => new Date(time).toLocaleDateString([], { day: 'numeric', month: 'short' })
const hourName = (h) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`
const minutes = (m) => (m === null ? '–' : m < 1 ? 'under 1 min' : `${Math.round(m)} min`)

async function fetchAll(query) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query().range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

function load(restaurantId) {
  return Promise.all([
    fetchAll(() => supabase.from('orders').select('*, order_items(*)').eq('restaurant_id', restaurantId).order('placed_at')),
    fetchAll(() => supabase.from('menu_items').select('id, is_veg, menu_categories(name)').eq('restaurant_id', restaurantId).order('id')),
    fetchAll(() => supabase.from('restaurant_ratings').select('rating, created_at').eq('restaurant_id', restaurantId).order('created_at')),
  ]).then(([orders, menu, ratings]) => ({ orders, menu, ratings }))
}

function Delta({ now, before }) {
  if (before === undefined) return null
  const percent = change(now, before)
  if (percent === null) return <small>No earlier orders to compare</small>
  const up = percent >= 0
  return (
    <small className={up ? 'up' : 'down'}>
      {up ? '▲' : '▼'} {Math.abs(percent).toFixed(0)}% on the period before
    </small>
  )
}

function Card({ title, note, className = '', children }) {
  return (
    <section className={`an-card ${className}`}>
      <h2>{title}</h2>
      {note && <p className="an-note">{note}</p>}
      {children}
    </section>
  )
}

export default function Analytics({ restaurant }) {
  const [raw, setRaw] = useState(null)
  const [error, setError] = useState('')
  const [days, setDays] = useState(30)

  useEffect(() => {
    let active = true
    const refresh = () =>
      load(restaurant.id).then(
        (result) => {
          if (!active) return
          setRaw(result)
          setError('')
        },
        (e) => active && setError(e.message),
      )
    refresh()
    const timer = setInterval(refresh, 30_000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [restaurant.id])

  const data = useMemo(() => raw && summarise({ ...raw, days }), [raw, days])

  if (!data) return <p className="rd-empty">{error ? `Couldn't load analytics: ${error}` : 'Adding up your numbers…'}</p>

  const { now, before, trend, step } = data
  const best = trend.reduce((a, b) => (b.sales > a.sales ? b : a), trend[0])
  // Show the hours the kitchen actually gets orders in, not all 24.
  const busy = data.hours.filter((h) => h.value > 0)
  const hours = busy.length ? data.hours.slice(Math.max(busy[0].hour - 1, 0), busy.at(-1).hour + 2) : data.hours

  return (
    <div className="an">
      <div className="an-ranges" role="group" aria-label="Period">
        {RANGES.map((r) => (
          <button key={r.label} type="button" aria-pressed={days === r.days} onClick={() => setDays(r.days)}>
            {r.label}
          </button>
        ))}
      </div>
      {error && <p className="rd-empty" role="alert">Couldn't refresh: {error}</p>}

      <section className="an-hero">
        <div>
          <p>Food sales</p>
          <strong>{rupees(now.sales)}</strong>
          <Delta now={now.sales} before={before?.sales} />
        </div>
        <p className="an-hero-side">
          {now.sales > 0
            ? `Best ${step === 7 ? 'week' : 'day'}: ${day(best.start)}, ${rupees(best.sales)}`
            : 'Sales appear here once orders are delivered.'}
        </p>
      </section>

      <AiInsights />

      <div className="an-stats">
        <div>
          <p>Delivered orders</p>
          <strong>{now.delivered}</strong>
          <Delta now={now.delivered} before={before?.delivered} />
        </div>
        <div>
          <p>Average order</p>
          <strong>{rupees(now.average)}</strong>
          <Delta now={now.average} before={before?.average} />
        </div>
        <div>
          <p>Rating</p>
          <strong>{data.rating === null ? '–' : `${data.rating.toFixed(1)} ★`}</strong>
          <small>{data.ratingCount} {data.ratingCount === 1 ? 'rating' : 'ratings'}</small>
        </div>
        <div>
          <p>Time to accept</p>
          <strong>{minutes(data.acceptMinutes)}</strong>
          <small>Cooking takes {minutes(data.prepMinutes)}</small>
        </div>
      </div>

      <div className="an-grid-cards">
        <Card title="Sales over time" note={step === 7 ? 'Each point is one week.' : 'Each point is one day.'} className="wide">
          <AreaChart
            label="Food sales over time"
            format={rupees}
            points={trend.map((p) => ({
              key: p.start,
              value: p.sales,
              tick: day(p.start),
              detail: `${step === 7 ? 'Week of ' : ''}${day(p.start)}, ${p.orders} ${p.orders === 1 ? 'order' : 'orders'}`,
            }))}
          />
          <details className="an-table">
            <summary>View as table</summary>
            <table>
              <thead>
                <tr><th>{step === 7 ? 'Week of' : 'Date'}</th><th>Orders</th><th>Sales</th></tr>
              </thead>
              <tbody>
                {trend.map((p) => (
                  <tr key={p.start}><td>{day(p.start)}</td><td>{p.orders}</td><td>{rupees(p.sales)}</td></tr>
                ))}
              </tbody>
            </table>
          </details>
        </Card>

        <Card title="What happened to orders">
          <Donut
            data={data.outcomes}
            total={now.orders}
            caption="orders"
            // Outcome colours carry meaning: good, waiting, refused, dropped.
            colors={[COLORS[4], COLORS[2], '#c92a2a', '#8a9289']}
          />
        </Card>
        <Card title="Sales by category">
          <Donut data={data.categories} total={rupees(data.categories.reduce((s, c) => s + c.value, 0))} caption="from dishes" format={rupees} />
        </Card>
        <Card title="Veg and non-veg" note="Dishes sold.">
          <Donut data={data.diet} total={data.diet[0].value + data.diet[1].value} caption="dishes" colors={[COLORS[4], COLORS[0]]} />
        </Card>

        <Card title="Top dishes" note="By number sold.">
          {data.topDishes.length ? (
            <BarList rows={data.topDishes.map((d) => ({ label: d.label, value: d.quantity, text: `${d.quantity} sold, ${rupees(d.value)}` }))} />
          ) : (
            <p className="an-none">Nothing sold in this period.</p>
          )}
        </Card>

        <Card title="Orders by hour" className="half">
          <ColumnChart
            label="Orders by hour of the day"
            bars={hours.map((h) => ({ key: h.hour, value: h.value, tick: hourName(h.hour), detail: `orders around ${hourName(h.hour)}` }))}
          />
        </Card>
        <Card title="Customer ratings" className="half">
          {data.ratingCount ? <BarList rows={data.stars} /> : <p className="an-none">No ratings in this period.</p>}
        </Card>

        <Card title="Busiest times of the week" className="full">
          <Heatmap grid={data.heat} days={WEEKDAYS} />
        </Card>
      </div>
    </div>
  )
}
