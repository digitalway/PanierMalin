const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Erreur serveur (${res.status})`);
  }
  return data;
}

export const api = {
  getMeta: () => request('/meta'),
  geocode: (q) => request(`/geocode?q=${encodeURIComponent(q)}`),
  getStores: (lat, lng, radiusKm = 15) =>
    request(`/stores?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&radiusKm=${radiusKm}`),
  getFlyers: (postalCode, refresh = false) =>
    request(`/flyers?postalCode=${encodeURIComponent(postalCode)}&refresh=${refresh}`),
  searchFlyers: (postalCode, q) =>
    request(`/search?postalCode=${encodeURIComponent(postalCode)}&q=${encodeURIComponent(q)}`),
  getImageFlyer: (bannerId, refresh = false) =>
    request(`/image-flyer/${encodeURIComponent(bannerId)}?refresh=${refresh}`),
  optimize: (payload) =>
    request('/optimize', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getRoute: (origin, stops) =>
    request('/route', {
      method: 'POST',
      body: JSON.stringify({ origin, stops }),
    }),
};
