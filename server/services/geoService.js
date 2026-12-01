import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  GROCERY_BANNERS,
  LOCATION_PRESETS,
} from '../data/montrealStores.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OSM_STORES_FILE = path.resolve(__dirname, '..', 'data', 'osmMontrealStores.json');

const USER_AGENT = 'PanierMalinMTL/1.0 (local grocery flyer optimizer)';
const geocodeCache = new Map();
const ROUTE_FACTOR_FALLBACK = 1.28;
const AVG_SPEED_KMH_FALLBACK = 34;

let cachedOsmDataset = null;
let cachedOsmMtime = 0;

function loadVerifiedOsmStores() {
  try {
    const stat = fs.statSync(OSM_STORES_FILE);
    if (!cachedOsmDataset || stat.mtimeMs !== cachedOsmMtime) {
      const raw = JSON.parse(fs.readFileSync(OSM_STORES_FILE, 'utf8'));
      cachedOsmDataset = raw;
      cachedOsmMtime = stat.mtimeMs;
    }
    return cachedOsmDataset;
  } catch (err) {
    console.error('[geoService] Impossible de charger osmMontrealStores.json:', err.message);
    return { stores: [], syncedAt: null, source: 'unavailable' };
  }
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function inferPostalCodeFromCoords(lat, lng) {
  let best = LOCATION_PRESETS[0];
  let bestDist = Infinity;
  for (const preset of LOCATION_PRESETS) {
    const d = haversineKm(lat, lng, preset.lat, preset.lng);
    if (d < bestDist) {
      bestDist = d;
      best = preset;
    }
  }
  return best.postalCode;
}

function inferZoneFromCoords(lat, lng) {
  if (lat > 45.55 && lng < -73.60) return 'Rive-Nord';
  if (lat > 45.67) return 'Rive-Nord';
  if (lat < 45.55 && lng > -73.53) return 'Rive-Sud';
  if (lat < 45.43) return 'Rive-Sud';
  return 'Montréal';
}

async function fetchJson(url, options = {}, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Géocode une adresse ou un code postal dans le Grand Montréal via OpenStreetMap Nominatim.
 */
export async function geocodeAddress(query) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return [];

  const cacheKey = cleanQuery.toLowerCase();
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey);
  }

  const matchedPresets = LOCATION_PRESETS.filter(
    (p) =>
      p.label.toLowerCase().includes(cacheKey) ||
      p.address.toLowerCase().includes(cacheKey) ||
      p.postalCode.toLowerCase() === cacheKey.replace(/\s+/g, '')
  );

  try {
    const searchQuery = /quebec|qc|montreal|montréal|laval|longueuil|brossard|terrebonne|blainville|repentigny|boucherville|chateauguay/i.test(
      cleanQuery
    )
      ? cleanQuery
      : `${cleanQuery}, Québec, Canada`;

    const url =
      `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=ca` +
      `&viewbox=-74.18,45.88,-73.18,45.25&bounded=1&q=${encodeURIComponent(searchQuery)}`;

    const typedHouseNumber = cleanQuery.match(/^(\d+[A-Za-z]?)\s+/)?.[1] || null;
    const results = await fetchJson(url, {}, 6000);
    const mapped = (Array.isArray(results) ? results : []).map((r) => {
      const lat = parseFloat(r.lat);
      const lng = parseFloat(r.lon);
      const rawPostal = r.address?.postcode || '';
      const postalCode = rawPostal
        ? rawPostal.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
        : inferPostalCodeFromCoords(lat, lng);

      const houseNumber = r.address?.house_number || (r.address?.road ? typedHouseNumber : null);
      const streetPart = [houseNumber, r.address?.road].filter(Boolean).join(' ');
      const cityPart =
        r.address?.city || r.address?.town || r.address?.municipality || r.address?.suburb;

      return {
        label: r.display_name,
        shortAddress: [streetPart, cityPart].filter(Boolean).join(', ') || r.display_name,
        lat,
        lng,
        postalCode,
        zone: inferZoneFromCoords(lat, lng),
        source: 'nominatim',
      };
    });

    if (mapped.length > 0) {
      geocodeCache.set(cacheKey, mapped);
      return mapped;
    }
  } catch {
    // Fallback presets below
  }

  return matchedPresets.map((p) => ({
    label: `${p.label} — ${p.address}`,
    shortAddress: p.address,
    lat: p.lat,
    lng: p.lng,
    postalCode: p.postalCode,
    zone: p.zone,
    source: 'preset',
  }));
}

function buildVerificationLinks(store) {
  const mapsQuery = encodeURIComponent(`${store.rawName || store.branchName}, ${store.address}`);
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`;
  const osmUrl = store.osmId
    ? `https://www.openstreetmap.org/${store.osmId}`
    : `https://www.openstreetmap.org/?mlat=${store.lat}&mlon=${store.lng}#map=17/${store.lat}/${store.lng}`;
  return { googleMapsUrl, osmUrl };
}

/**
 * Trouve les VRAIES succursales physiques OpenStreetMap les plus proches de l'adresse de départ.
 * Retourne aussi jusqu'à 4 succursales alternatives vérifiées par bannière pour permettre à l'utilisateur de choisir.
 */
export async function findNearestBranches(origin, bannerIds = null, radiusKm = 20) {
  const targetBanners = bannerIds?.length ? bannerIds : Object.keys(GROCERY_BANNERS);
  const dataset = loadVerifiedOsmStores();
  const osmStores = Array.isArray(dataset.stores) ? dataset.stores : [];
  const originZone = origin.zone || inferZoneFromCoords(origin.lat, origin.lng);

  const nearestByBanner = [];

  for (const bannerId of targetBanners) {
    const bannerInfo = GROCERY_BANNERS[bannerId];
    if (!bannerInfo) continue;

    const candidates = osmStores
      .filter((b) => b.bannerId === bannerId)
      .map((b) => {
        const km = Number(haversineKm(origin.lat, origin.lng, b.lat, b.lng).toFixed(2));
        // Pénalité pont/rivière pour éviter d'envoyer quelqu'un de la Rive-Sud à Montréal à vol d'oiseau
        const bridgePenaltyKm = b.zone && originZone && b.zone !== originZone ? 5.0 : 0;
        return {
          ...b,
          straightLineKm: km,
          _rankKm: km + bridgePenaltyKm,
        };
      })
      .filter((b) => b.straightLineKm <= Math.max(radiusKm, 25))
      .sort((a, b) => a._rankKm - b._rankKm);

    if (candidates.length === 0) continue;

    // Préférer une succursale avec numéro civique si deux candidats sont quasiment à la même distance (< 0.5 km)
    let chosen = candidates[0];
    if (!chosen.housenumber) {
      const withCivic = candidates.find(
        (c) => c.housenumber && c._rankKm - chosen._rankKm <= 0.5
      );
      if (withCivic) chosen = withCivic;
    }

    const links = buildVerificationLinks(chosen);

    nearestByBanner.push({
      bannerId,
      bannerName: bannerInfo.name,
      color: bannerInfo.color,
      badgeBg: bannerInfo.badgeBg,
      badgeText: bannerInfo.badgeText,
      regularPriceFactor: bannerInfo.regularPriceFactor,
      osmId: chosen.osmId,
      branchName: chosen.branchName,
      address: chosen.address,
      lat: chosen.lat,
      lng: chosen.lng,
      zone: chosen.zone,
      straightLineKm: chosen.straightLineKm,
      source: 'OpenStreetMap vérifié',
      ...links,
      alternativeBranches: candidates.slice(0, 5).map((c) => ({
        osmId: c.osmId,
        branchName: c.branchName,
        address: c.address,
        lat: c.lat,
        lng: c.lng,
        zone: c.zone,
        straightLineKm: c.straightLineKm,
        ...buildVerificationLinks(c),
      })),
    });
  }

  nearestByBanner.sort((a, b) => a.straightLineKm - b.straightLineKm);

  return {
    stores: nearestByBanner,
    osmUsed: true,
    datasetSyncedAt: dataset.syncedAt,
    datasetTotalStores: osmStores.length,
  };
}

/**
 * Calcule la matrice de distances routières réelles (km) et durées (min) via OSRM.
 */
export async function getDistanceMatrix(origin, stores) {
  const points = [origin, ...stores];
  const n = points.length;

  const fallbackMatrix = () => {
    const distancesKm = Array.from({ length: n }, () => Array(n).fill(0));
    const durationsMin = Array.from({ length: n }, () => Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const km = haversineKm(points[i].lat, points[i].lng, points[j].lat, points[j].lng) * ROUTE_FACTOR_FALLBACK;
        distancesKm[i][j] = Number(km.toFixed(2));
        durationsMin[i][j] = Number(((km / AVG_SPEED_KMH_FALLBACK) * 60).toFixed(1));
      }
    }
    return { distancesKm, durationsMin, routingSource: 'estimated' };
  };

  if (stores.length === 0) {
    return { distancesKm: [[0]], durationsMin: [[0]], routingSource: 'osrm' };
  }

  try {
    const coords = points.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
    const url = `https://router.project-osrm.org/table/v1/driving/${coords}?annotations=distance,duration`;
    const data = await fetchJson(url, {}, 6000);

    if (data.code !== 'Ok' || !Array.isArray(data.distances) || !Array.isArray(data.durations)) {
      return fallbackMatrix();
    }

    const distancesKm = data.distances.map((row, i) =>
      row.map((meters, j) => {
        if (i === j) return 0;
        if (meters == null) {
          return Number(
            (haversineKm(points[i].lat, points[i].lng, points[j].lat, points[j].lng) * ROUTE_FACTOR_FALLBACK).toFixed(2)
          );
        }
        return Number((meters / 1000).toFixed(2));
      })
    );

    const durationsMin = data.durations.map((row, i) =>
      row.map((sec, j) => {
        if (i === j) return 0;
        if (sec == null) {
          return Number(((distancesKm[i][j] / AVG_SPEED_KMH_FALLBACK) * 60).toFixed(1));
        }
        return Number((sec / 60).toFixed(1));
      })
    );

    return { distancesKm, durationsMin, routingSource: 'osrm' };
  } catch {
    return fallbackMatrix();
  }
}

/**
 * Retourne le tracé routier réel (GeoJSON [lat, lng][]) via OSRM.
 */
export async function getRouteGeometry(waypoints) {
  if (!waypoints || waypoints.length < 2) return null;

  try {
    const coords = waypoints.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;
    const data = await fetchJson(url, {}, 6000);

    const route = data.routes?.[0];
    if (!route?.geometry?.coordinates) {
      return {
        coordinates: waypoints.map((p) => [p.lat, p.lng]),
        source: 'straight',
      };
    }

    return {
      coordinates: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      distanceKm: Number((route.distance / 1000).toFixed(2)),
      durationMin: Number((route.duration / 60).toFixed(1)),
      source: 'osrm',
    };
  } catch {
    return {
      coordinates: waypoints.map((p) => [p.lat, p.lng]),
      source: 'straight',
    };
  }
}
