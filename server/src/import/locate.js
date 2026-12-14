// Fills in map coordinates and the neighbourhood using OpenStreetMap's Nominatim.
// Its usage policy asks for at most one request a second and for results to be cached.
import { Place } from '../models.js';

const API = 'https://nominatim.openstreetmap.org';
const AGENT = 'FlockrBot/1.0 (Riga event discovery; student project)';

async function nominatim(path, params) {
  await new Promise((resolve) => setTimeout(resolve, 1100));
  const url = `${API}/${path}?${new URLSearchParams({ format: 'jsonv2', addressdetails: '1', 'accept-language': 'lv', ...params })}`;
  const res = await fetch(url, { headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  return res.json();
}

const area = (address) => address?.suburb || address?.neighbourhood || address?.city_district || address?.town || address?.city || '';

export function createLocator(lookup = nominatim) {
  return async ({ location, address }) => {
    // "Vaļņu iela 9-3" or a long postal line: the street and number are enough.
    const street = address.split(',')[0].replace(/\(.*?\)/g, '').replace(/(\d+[a-z]?)[-/]\d+/i, '$1').trim();
    const key = location ? `${location.lat.toFixed(4)},${location.lng.toFixed(4)}` : street.toLowerCase();
    if (!key) return { location: null, neighbourhood: '' };

    const cached = await Place.findById(key).lean();
    if (cached) return { location: location || cached.location, neighbourhood: cached.neighbourhood };

    try {
      let point = location;
      let found;
      if (location) {
        found = await lookup('reverse', { lat: location.lat, lon: location.lng, zoom: '16' });
      } else {
        [found] = await lookup('search', { q: `${street}, Rīga, Latvia`, limit: '1' });
        point = found ? { lat: Number(found.lat), lng: Number(found.lon) } : null;
      }
      const result = { location: point, neighbourhood: area(found?.address) };
      await Place.create({ _id: key, ...result });
      return result;
    } catch {
      // Not cached, so the next import tries again.
      return { location, neighbourhood: '' };
    }
  };
}
