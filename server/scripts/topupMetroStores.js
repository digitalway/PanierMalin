/**
 * Complète osmMontrealStores.json avec les succursales Metro / Métro, Provigo et PA
 * (car "Metro" seul dans Nominatim retourne aussi les stations de métro STM).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { normalizeBannerId } from '../data/montrealStores.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FILE = path.resolve(__dirname, '..', 'data', 'osmMontrealStores.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TARGET_QUERIES = [
  { bannerId: 'metro', q: 'Metro, Montréal', viewbox: '-73.98,45.71,-73.47,45.40' },
  { bannerId: 'metro', q: 'Métro, Montréal', viewbox: '-73.98,45.71,-73.47,45.40' },
  { bannerId: 'metro', q: 'Metro, Longueuil', viewbox: '-73.60,45.60,-73.35,45.42' },
  { bannerId: 'metro', q: 'Metro, Brossard', viewbox: '-73.58,45.52,-73.35,45.38' },
  { bannerId: 'metro', q: 'Metro, Boucherville', viewbox: '-73.50,45.65,-73.25,45.50' },
  { bannerId: 'metro', q: 'Metro, Châteauguay', viewbox: '-73.85,45.45,-73.55,45.32' },
  { bannerId: 'metro', q: 'Metro, Laval', viewbox: '-73.92,45.67,-73.58,45.50' },
  { bannerId: 'metro', q: 'Metro, Terrebonne', viewbox: '-73.75,45.78,-73.52,45.66' },
  { bannerId: 'metro', q: 'Metro, Repentigny', viewbox: '-73.56,45.80,-73.35,45.68' },
  { bannerId: 'metro', q: 'Metro, Blainville', viewbox: '-73.98,45.75,-73.75,45.60' },
  { bannerId: 'metro', q: 'Metro, Saint-Eustache', viewbox: '-74.02,45.64,-73.80,45.50' },
  { bannerId: 'pa', q: 'PA, Montréal', viewbox: '-73.70,45.60,-73.50,45.45' },
  { bannerId: 'provigo', q: 'Provigo Le Marché', viewbox: '-74.05,45.82,-73.22,45.30' },
  { bannerId: 'tradition', q: 'Tradition, Québec', viewbox: '-74.05,45.82,-73.22,45.30' },
];

function inferZone(lat, lng, city = '') {
  const c = String(city || '').toLowerCase();
  if (/longueuil|brossard|boucherville|saint-hubert|saint-lambert|greenfield|la prairie|candiac|delson|saint-constant|châteauguay|chateauguay|saint-bruno|sainte-julie|varennes|beloeil|chambly|carignan|mercier|sainte-catherine|saint-basile/i.test(c)) {
    return 'Rive-Sud';
  }
  if (/laval|terrebonne|mascouche|repentigny|blainville|boisbriand|rosemère|rosemere|saint-eustache|deux-montagnes|sainte-thérèse|sainte-therese|lorraine|bois-des-filion|charlemagne|assomption|mirabel|saint-jérôme|saint-jerome|sainte-marthe/i.test(c)) {
    return 'Rive-Nord';
  }
  if (/montréal|montreal|verdun|lasalle|lachine|anjou|saint-léonard|saint-leonard|pointe-claire|kirkland|dollard|dorval|saint-laurent|westmount|outremont/i.test(c)) {
    return 'Montréal';
  }
  if (lat > 45.55 && lng < -73.60) return 'Rive-Nord';
  if (lat > 45.67) return 'Rive-Nord';
  if (lat < 45.55 && lng > -73.53) return 'Rive-Sud';
  if (lat < 45.43) return 'Rive-Sud';
  return 'Montréal';
}

function buildCleanAddress(item) {
  const a = item.address || {};
  const streetPart = [a.house_number, a.road].filter(Boolean).join(' ').trim();
  const city = a.city || a.town || a.municipality || a.village || a.suburb || a.borough || '';
  const pc = a.postcode || '';
  if (!streetPart) return null;
  const parts = [streetPart];
  if (city) parts.push(city);
  parts.push('QC');
  if (pc) parts.push(pc);
  return parts.join(', ');
}

async function run() {
  const existing = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const storesByOsmId = new Map(existing.stores.map((s) => [s.osmId, s]));
  const coordBuckets = new Map(
    existing.stores.map((s) => [`${s.bannerId}|${s.lat.toFixed(3)}|${s.lng.toFixed(3)}`, s.osmId])
  );

  let added = 0;

  for (const tq of TARGET_QUERIES) {
    const url =
      `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=40&countrycodes=ca` +
      `&viewbox=${encodeURIComponent(tq.viewbox)}&bounded=1&q=${encodeURIComponent(tq.q)}`;

    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'PanierMalinMTL/1.0',
          'Accept-Language': 'fr-CA,fr;q=0.9',
        },
      });
      const items = res.ok ? await res.json() : [];
      for (const item of items) {
        if (item.category !== 'shop' || item.type !== 'supermarket') continue;
        const name = String(item.name || '').trim();
        if (!name) continue;
        if (normalizeBannerId(name) !== tq.bannerId) continue;

        const lat = parseFloat(item.lat);
        const lng = parseFloat(item.lon);
        const address = buildCleanAddress(item);
        if (!address || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;

        const osmId = `${item.osm_type}/${item.osm_id}`;
        const bucket = `${tq.bannerId}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
        if (storesByOsmId.has(osmId) || coordBuckets.has(bucket)) continue;

        const a = item.address || {};
        const city = a.city || a.town || a.municipality || a.suburb || '';
        const street = a.road || '';

        storesByOsmId.set(osmId, {
          osmId,
          bannerId: tq.bannerId,
          branchName: street ? `${name} — ${street}` : name,
          rawName: name,
          address,
          street,
          housenumber: a.house_number || null,
          city: city || null,
          postcode: a.postcode || null,
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          zone: inferZone(lat, lng, city || a.borough || ''),
          source: 'osm_nominatim',
        });
        coordBuckets.set(bucket, osmId);
        added++;
      }
    } catch {}

    await sleep(1100);
  }

  const stores = Array.from(storesByOsmId.values()).sort(
    (a, b) => a.bannerId.localeCompare(b.bannerId) || a.address.localeCompare(b.address)
  );

  const byBanner = {};
  for (const s of stores) byBanner[s.bannerId] = (byBanner[s.bannerId] || 0) + 1;

  existing.syncedAt = new Date().toISOString();
  existing.totalStores = stores.length;
  existing.stores = stores;

  fs.writeFileSync(FILE, JSON.stringify(existing, null, 2), 'utf8');
  console.log(`+${added} succursales ajoutées. Total vérifié OSM : ${stores.length}`);
  console.log('Par bannière :', byBanner);
}

run();
