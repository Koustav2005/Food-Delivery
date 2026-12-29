// Small SVG charts for the Analytics tab. Colours are validated for colour-blind
// separation in this order; every value is also written out as text.
import { useEffect, useRef, useState } from 'react'
import { COLORS } from './chartColors'

function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(600)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

// A round number at or above the largest value, so grid labels read cleanly.
function ceiling(max) {
  if (max <= 4) return 4
  const unit = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 4, 6, 8, 10].map((n) => n * unit).find((n) => n >= max)
}

const short = (n) => (n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(Math.round(n)))

function Tooltip({ x, y, children }) {
  return (
    <div className="an-tip" style={{ left: x, top: y }} role="status">
      {children}
    </div>
  )
}

export function AreaChart({ points, format, label }) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState(null)
  const height = 240
  const pad = { left: 44, right: 12, top: 14, bottom: 26 }
  const max = ceiling(Math.max(...points.map((p) => p.value), 0))
  const inner = Math.max(width - pad.left - pad.right, 1)
  const x = (i) => pad.left + (points.length === 1 ? inner / 2 : (i / (points.length - 1)) * inner)
  const y = (v) => pad.top + (1 - v / max) * (height - pad.top - pad.bottom)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join('')
  const every = Math.ceil(points.length / Math.max(Math.floor(inner / 70), 1))

  const move = (e) => {
    const offset = e.clientX - e.currentTarget.getBoundingClientRect().left - pad.left
    const i = Math.round((offset / inner) * (points.length - 1))
    setActive(Math.min(Math.max(i, 0), points.length - 1))
  }

  return (
    <div ref={ref} className="an-plot">
      <svg width={width} height={height} role="img" aria-label={label} onPointerMove={move} onPointerLeave={() => setActive(null)}>
        <defs>
          <linearGradient id="an-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={COLORS[0]} stopOpacity="0.3" />
            <stop offset="1" stopColor={COLORS[0]} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={y(max * t)} y2={y(max * t)} className="an-grid" />
            <text x={pad.left - 8} y={y(max * t) + 4} textAnchor="end" className="an-axis">
              {short(max * t)}
            </text>
          </g>
        ))}
        {points.map(
          (p, i) =>
            (points.length - 1 - i) % every === 0 && (
              <text key={p.key} x={x(i)} y={height - 6} textAnchor={i === points.length - 1 ? 'end' : 'middle'} className="an-axis">
                {p.tick}
              </text>
            ),
        )}
        <path d={`${line}L${x(points.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill="url(#an-area)" />
        <path d={line} pathLength="1" className="an-line" stroke={COLORS[0]} />
        {active !== null && (
          <g>
            <line x1={x(active)} x2={x(active)} y1={pad.top} y2={y(0)} className="an-cross" />
            <circle cx={x(active)} cy={y(points[active].value)} r="5" fill={COLORS[0]} stroke="#fff" strokeWidth="2" />
          </g>
        )}
      </svg>
      {active !== null && (
        <Tooltip x={x(active)} y={y(points[active].value)}>
          <strong>{format(points[active].value)}</strong>
          <span>{points[active].detail}</span>
        </Tooltip>
      )}
    </div>
  )
}

export function ColumnChart({ bars, label }) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState(null)
  const height = 200
  const pad = { left: 30, top: 10, bottom: 24 }
  const max = ceiling(Math.max(...bars.map((b) => b.value), 0))
  const slot = Math.max(width - pad.left, 1) / bars.length
  const barWidth = Math.min(Math.max(slot - 2, 2), 28)
  const y = (v) => pad.top + (1 - v / max) * (height - pad.top - pad.bottom)
  const every = Math.ceil(36 / slot)

  return (
    <div ref={ref} className="an-plot">
      <svg width={width} height={height} role="img" aria-label={label} onPointerLeave={() => setActive(null)}>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width} y1={y(max * t)} y2={y(max * t)} className="an-grid" />
            <text x={pad.left - 6} y={y(max * t) + 4} textAnchor="end" className="an-axis">
              {short(max * t)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const left = pad.left + i * slot + (slot - barWidth) / 2
          const h = y(0) - y(b.value)
          const r = Math.min(4, h, barWidth / 2)
          return (
            <g key={b.key} onPointerEnter={() => setActive(i)}>
              <rect x={pad.left + i * slot} y={pad.top} width={slot} height={height - pad.top - pad.bottom} fill="transparent" />
              {h > 0 && (
                <path
                  className="an-column"
                  style={{ opacity: active === null || active === i ? 1 : 0.45 }}
                  fill={COLORS[0]}
                  d={`M${left},${y(0)}v${-(h - r)}q0,${-r} ${r},${-r}h${barWidth - 2 * r}q${r},0 ${r},${r}v${h - r}Z`}
                />
              )}
              {i % every === 0 && (
                <text x={left + barWidth / 2} y={height - 6} textAnchor="middle" className="an-axis">
                  {b.tick}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      {active !== null && (
        <Tooltip x={pad.left + active * slot + slot / 2} y={y(bars[active].value)}>
          <strong>{bars[active].value}</strong>
          <span>{bars[active].detail}</span>
        </Tooltip>
      )}
    </div>
  )
}

export function Donut({ data, total, caption, format = String, colors = COLORS }) {
  const [active, setActive] = useState(null)
  const sumValue = data.reduce((s, d) => s + d.value, 0)
  const radius = 62
  const around = 2 * Math.PI * radius
  const gap = data.filter((d) => d.value > 0).length > 1 ? 2.5 : 0
  const arcs = data.map((d, i) => {
    const before = data.slice(0, i).reduce((s, x) => s + x.value, 0)
    return { ...d, color: colors[i], length: (d.value / sumValue) * around, offset: (before / sumValue) * around }
  })
  const share = (v) => `${Math.round((v / sumValue) * 100)}%`
  const shown = active === null ? null : arcs[active]

  if (!sumValue) return <p className="an-none">Nothing to show for this period.</p>

  return (
    <div className="an-donut">
      <svg viewBox="0 0 160 160" width="160" height="160" role="img" aria-label={caption}>
        <g transform="rotate(-90 80 80)">
          {arcs.map(
            (a, i) =>
              a.value > 0 && (
                <circle
                  key={a.label}
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke={a.color}
                  strokeWidth={active === i ? 26 : 20}
                  strokeDasharray={`${Math.max(a.length - gap, 0.5)} ${around}`}
                  strokeDashoffset={-a.offset}
                  onPointerEnter={() => setActive(i)}
                  onPointerLeave={() => setActive(null)}
                />
              ),
          )}
        </g>
        <text x="80" y="80" textAnchor="middle" className={`an-donut-total ${String(total).length > 7 ? 'long' : ''}`}>
          {shown ? share(shown.value) : total}
        </text>
        <text x="80" y="98" textAnchor="middle" className="an-axis">
          {shown ? shown.label : caption}
        </text>
      </svg>
      <ul className="an-legend">
        {arcs.map((a, i) => (
          <li key={a.label} className={active === i ? 'active' : ''} onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)}>
            <i style={{ background: a.color }} />
            <span>{a.label}</span>
            <strong>{format(a.value)}</strong>
            <small>{share(a.value)}</small>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function BarList({ rows }) {
  const max = Math.max(...rows.map((r) => r.value), 1)
  return (
    <ul className="an-bars">
      {rows.map((r) => (
        <li key={r.label}>
          <div>
            <span>{r.label}</span>
            <strong>{r.text ?? r.value}</strong>
          </div>
          <div className="an-track">
            <b style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

const hourName = (h) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`

export function Heatmap({ grid, days }) {
  const [active, setActive] = useState(null)
  const max = Math.max(...grid.flat(), 1)
  // One hue, light to dark; empty cells stay neutral.
  const shade = (v) => (v ? `color-mix(in oklab, ${COLORS[0]} ${25 + (v / max) * 75}%, #fff)` : '#eef0ea')

  return (
    <div className="an-heat">
      <div className="an-heat-grid" onPointerLeave={() => setActive(null)}>
        {grid.map((row, d) => (
          <div key={days[d]} className="an-heat-row">
            <span>{days[d]}</span>
            {row.map((v, h) => (
              <i key={h} style={{ background: shade(v) }} title={`${days[d]} ${hourName(h)}: ${v} orders`} onPointerEnter={() => setActive({ d, h, v })} />
            ))}
          </div>
        ))}
        <div className="an-heat-row an-heat-hours">
          <span />
          {grid[0].map((_, h) => (
            <em key={h}>{h % 6 === 0 ? hourName(h) : ''}</em>
          ))}
        </div>
      </div>
      <p className="an-note">
        {active ? `${days[active.d]} at ${hourName(active.h)}: ${active.v} ${active.v === 1 ? 'order' : 'orders'}` : 'Darker squares are busier. Point at one for the count.'}
      </p>
    </div>
  )
}
