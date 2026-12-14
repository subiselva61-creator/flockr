import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';

const RIGA = [56.9496, 24.1052];

const pin = (label) => L.divIcon({ className: '', html: `<span class="pin"><b>${Number(label) || ''}</b></span>`, iconSize: [34, 34], iconAnchor: [17, 34] });

/**
 * OpenStreetMap via Leaflet. `markers` are {key, lat, lng, count}; `onSelect` gets the key,
 * `onPick` gets the coordinates of a click on the map (used by the organizer form).
 */
export default function MapView({ markers, onSelect, onPick, center, zoom = 12, className = '' }) {
  const element = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const handlers = useRef({});
  handlers.current = { onSelect, onPick };

  useEffect(() => {
    map.current = L.map(element.current).setView(center || RIGA, zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    map.current.on('click', (e) => handlers.current.onPick?.(e.latlng));
    return () => map.current.remove();
    // The map is created once; markers are updated below.
  }, []);

  useEffect(() => {
    layer.current.clearLayers();
    for (const m of markers) {
      L.marker([m.lat, m.lng], { icon: pin(m.count), title: m.title, alt: m.title })
        .on('click', () => handlers.current.onSelect?.(m.key))
        .addTo(layer.current);
    }
  }, [markers]);

  return <div ref={element} className={`map ${className}`} />;
}
