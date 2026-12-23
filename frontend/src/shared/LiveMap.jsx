import { useEffect, useMemo } from 'react'
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'

// Branded vector markers keep the map consistent with the rest of the app and
// avoid the platform-dependent appearance of emoji glyphs.
function markerIcon(markerId) {
  const color = markerId === 'driver' ? '#087f78' : markerId === 'restaurant' ? '#f0a629' : '#334155'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="38" height="46" viewBox="0 0 38 46"><path d="M19 44S34 29.4 34 16.8C34 8.5 27.3 2 19 2S4 8.5 4 16.8C4 29.4 19 44 19 44Z" fill="${color}" stroke="#fff" stroke-width="2"/><circle cx="19" cy="17" r="6" fill="#fff"/><path d="M16 17h6M19 14v6" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/></svg>`
  return L.divIcon({
    html: svg,
    className: 'livemap-vector-icon',
    iconSize: [38, 46],
    iconAnchor: [19, 44],
  })
}

// Fits the map to all markers once, when the set of markers (not their
// positions) changes — avoids fighting the user's pan/zoom on every tick of
// a moving driver marker.
function FitBounds({ markers }) {
  const map = useMap()
  const key = markers.map((m) => m.id).join(',')

  useEffect(() => {
    if (markers.length === 0) return
    if (markers.length === 1) {
      map.setView([markers[0].lat, markers[0].lng], 15)
      return
    }
    const bounds = L.latLngBounds(markers.map((m) => [m.lat, m.lng]))
    map.fitBounds(bounds, { padding: [40, 40] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return null
}

export default function LiveMap({ markers, height = 320 }) {
  const center = useMemo(() => {
    if (markers.length === 0) return [12.9716, 77.5946]
    return [markers[0].lat, markers[0].lng]
  }, [markers])

  return (
    <div style={{ height, borderRadius: 16, overflow: 'hidden' }}>
      <MapContainer center={center} zoom={14} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds markers={markers} />
        {markers.map((m) => (
          <Marker key={m.id} position={[m.lat, m.lng]} icon={markerIcon(m.id)}>
            {m.label && <Popup>{m.label}</Popup>}
          </Marker>
        ))}
      </MapContainer>
    </div>
  )
}
