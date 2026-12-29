import { useAi } from '../../lib/aiApi'

const clock = (h) => `${h % 12 || 12}${h % 24 < 12 ? 'am' : 'pm'}`

export default function DriverInsights() {
  const { data } = useAi('/driver/insights')
  if (!data || (!data.windows.length && !data.hotspots.length)) return null
  return (
    <div className="rounded-2xl bg-white p-5 text-left shadow-lg">
      <h3 className="text-lg font-bold">Plan your shift</h3>
      {data.windows.length > 0 && (
        <p className="mt-2 text-sm text-slate-600">
          Busiest on {data.weekday}s:{' '}
          <strong>{data.windows.map((w) => `${clock(w.start)} to ${clock(w.start + 3)}`).join(' and ')}</strong>
        </p>
      )}
      {data.hotspots.length > 0 && (
        <>
          <p className="mt-3 text-sm font-semibold">Wait near these kitchens in the next few hours</p>
          <ul className="mt-1 list-none p-0">
            {data.hotspots.map((r) => (
              <li key={r.id} className="flex justify-between gap-3 py-1 text-sm">
                <span>{r.name}</span>
                <a className="font-semibold text-brand-600" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}`}>
                  Directions
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      {data.perTrip && (
        <p className="mt-3 text-sm text-slate-600">
          You average <strong>₹{Math.round(data.perTrip)}</strong> a delivery, so five more is about ₹{Math.round(data.perTrip * 5)}.
        </p>
      )}
      <p className="mt-2 text-xs text-slate-400">Estimated from the last 60 days of orders.</p>
    </div>
  )
}
