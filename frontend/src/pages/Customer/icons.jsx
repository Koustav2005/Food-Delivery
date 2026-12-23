// Small inline icons for the customer shell (stroke follows currentColor).

const base = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
}

export function IconHome(props) {
  return (
    <svg {...base} {...props}>
      <path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />
    </svg>
  )
}

export function IconOrders(props) {
  return (
    <svg {...base} {...props}>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
      <path d="M9 8h6M9 12h6" />
    </svg>
  )
}

export function IconProfile(props) {
  return (
    <svg {...base} {...props}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
    </svg>
  )
}

export function IconBag(props) {
  return (
    <svg {...base} {...props}>
      <path d="M5 8h14l-1 12H6z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </svg>
  )
}

export function IconPin(props) {
  return (
    <svg {...base} {...props}>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </svg>
  )
}

// Brand mark: three stacked tiffin tins with a carrying clasp.
export function BrandMark({ size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M12 2.5h8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M16 2.5v4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="6" y="7" width="20" height="6" rx="2.5" fill="currentColor" />
      <rect x="6" y="14.5" width="20" height="6" rx="2.5" fill="currentColor" opacity=".72" />
      <rect x="6" y="22" width="20" height="6" rx="2.5" fill="currentColor" opacity=".45" />
    </svg>
  )
}
