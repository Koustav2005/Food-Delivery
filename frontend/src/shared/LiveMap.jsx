import { useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import './liveMap.css'

const GLYPHS = {
  // storefront
  restaurant: '<path d="M4 10v9h16v-9M3 10l2-5h14l2 5H3Zm6 9v-5h6v5"/>',
  // house
  address: '<path d="M4 11l8-7 8 7M6 10v9h12v-9M10 19v-5h4v5"/>',
  // scooter
  driver: '<circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M8.500 17H14l3-8h-3M15 9l3 6M6 13h6v4"/>',
}

function markerIcon(id) {
  return L.divIcon({
    className: `lm-pin lm-pin-${id}`,
    html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${GLYPHS[id] ?? GLYPHS.address}</svg>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  })
}

// Built once: a new icon object on each render would recreate the marker's DOM
// and stop it gliding.
const ICONS = Object.fromEntries(Object.keys(GLYPHS).map((id) => [id, markerIcon(id)]))

// Refits when the set of markers or the trip stage changes, not on every
// position tick, so it doesn't fight the user's pan and zoom.
function FitBounds({ markers, fitKey }) {
  const map = useMap()
  const key = `${fitKey}:${markers.map((m) => m.id).join(',')}`

  useEffect(() => {
    if (markers.length === 0) return
    map.fitBounds(L.latLngBounds(markers.map((m) => [m.lat, m.lng])), { padding: [48, 48], maxZoom: 16 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return null
}

// `route` is a list of {lat, lng} still to be travelled.
export default function LiveMap({ markers, route = [], fitKey = '', height = 320 }) {
  const center = markers[0] ? [markers[0].lat, markers[0].lng] : [12.9716, 77.5946]

  return (
    <div className="lm-map" style={{ height }}>
      <MapContainer center={center} zoom={14} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds markers={markers} fitKey={fitKey} />
        {route.length > 1 && (
          <Polyline positions={route.map((p) => [p.lat, p.lng])} pathOptions={{ color: '#e4470c', weight: 4, dashArray: '2 10' }} />
        )}
        {markers.map((m) => (
          <Marker key={m.id} position={[m.lat, m.lng]} icon={ICONS[m.id] ?? ICONS.address} zIndexOffset={m.id === 'driver' ? 500 : 0}>
            {m.label && <Popup>{m.label}</Popup>}
          </Marker>
        ))}
      </MapContainer>
    </div>
  )
}
