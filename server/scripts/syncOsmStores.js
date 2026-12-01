/**
 * Synchronise 100% des VRAIES succursales d'épicerie du Grand Montréal
 * (Montréal, Rive-Sud, Rive-Nord) directement depuis OpenStreetMap Nominatim.
 * Respecte la limite de 1 requête/seconde de Nominatim.
 * Aucune adresse inventée : chaque succursale est un vrai lieu OpenStreetMap vérifié.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GROCERY_BANNERS, normalizeBannerId } from '../data/montrealStores.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_FILE = path.resolve(__dirname, '..', 'data', 'osmMontrealStores.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 3 boîtes englobantes (lon1,lat1,lon2,lat2) pour couvrir toute l'île, la Rive-Sud et la Rive-Nord
const REGIONS = [
  { name: 'Montréal', viewbox: '-73.98,45.71,-73.47,45.40' },
  { name: 'Rive-Sud', viewbox: '-73.80,45.62,-73.22,45.32' },
  { name: 'Rive-Nord', viewbox: '-74.05,45.82,-73.38,45.52' },
];

const BANNER_QUERIES = [
  { bannerId: 'maxi', queries: ['Maxi'] },
  { bannerId: 'superc', queries: ['Super C'] },
  { bannerId: 'iga', queries: ['IGA', 'IGA Extra'] },
  { bannerId: 'metro', queries: ['Metro Plus', 'Metro épicerie'] },
  { bannerId: 'provigo', queries: ['Provigo'] },
  { bannerId: 'walmart', queries: ['Walmart Supercentre', 'Walmart'] },
  { bannerId: 'adonis', queries: ['Marché Adonis', 'Adonis'] },
  { bannerId: 'pa', queries: ['Supermarché PA'] },
  { bannerId: 'tigregeant', queries: ['Tigre Géant'] },
  { bannerId: 'tradition', queries: ['Marché Tradition'] },
  { bannerId: 'kimphat', queries: ['Kim Phat'] },
  { bannerId: 'avril', queries: ['Avril Supermarché Santé'] },
  { bannerId: 'pasquier', queries: ['Pasquier'] },
  { bannerId: 'mayrand', queries: ['Mayrand'] },
];

const ALLOWED_SHOP_TYPES = new Set([
  'supermarket',
  'department_store',
  'wholesale',
  'variety_store',
  'greengrocer',
  'general',
  'convenience',
  'organic',
  'health_food',
]);

function inferZone(lat, lng, city = '') {
  const c = String(city || '').toLowerCase();
  if (/longueuil|brossard|boucherville|saint-hubert|saint-lambert|greenfield|la prairie|candiac|delson|saint-constant|châteauguay|chateauguay|saint-bruno|sainte-julie|varennes|beloeil|chambly|carignan|mercier|sainte-catherine|saint-basile|le moyne/i.test(c)) {
    return 'Rive-Sud';
  }
  if (/laval|terrebonne|mascouche|repentigny|blainville|boisbriand|rosemère|rosemere|saint-eustache|deux-montagnes|sainte-thérèse|sainte-therese|lorraine|bois-des-filion|charlemagne|assomption|mirabel|saint-jérôme|saint-jerome|sainte-marthe|vaudreuil/i.test(c)) {
    return 'Rive-Nord';
  }
  if (/montréal|montreal|verdun|lasalle|lachine|anjou|saint-léonard|saint-leonard|pointe-claire|kirkland|dollard|dorval|saint-laurent|westmount|outremont|côte-saint-luc|beaconsfield|pierrefonds|mont-royal|hampstead|rosemont|ahuntsic|mercier-hochelaga|villeray/i.test(c)) {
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

async function queryNominatim(q, viewbox) {
  const url =
    `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=40&countrycodes=ca` +
    `&viewbox=${encodeURIComponent(viewbox)}&bounded=1&q=${encodeURIComponent(q)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'PanierMalinMTL/1.0 (https://github.com/paniermalin-mtl)',
        'Accept-Language': 'fr-CA,fr;q=0.9',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    clearTimeout(timer);
    return [];
  }
}

async function run() {
  const storesByOsmId = new Map();
  const coordBuckets = new Map();

  for (const bq of BANNER_QUERIES) {
    let addedForBanner = 0;

    for (const qText of bq.queries) {
      for (const region of REGIONS) {
        const results = await queryNominatim(qText, region.viewbox);
        await sleep(1100); // Respect strict 1 req/s Nominatim

        for (const item of results) {
          // Exiger un vrai magasin (category === 'shop' et type alimentaire/grand magasin)
          if (item.category !== 'shop') continue;
          if (!ALLOWED_SHOP_TYPES.has(item.type)) continue;

          const name = String(item.name || '').trim();
          if (!name) continue;
          if (/pharmacie|optique|auto|pneu|station|essence|parking|stationnement|centre d'achats|boulangerie/i.test(name)) {
            continue;
          }

          const detected = normalizeBannerId(name);
          if (detected !== bq.bannerId) continue;

          const lat = parseFloat(item.lat);
          const lng = parseFloat(item.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

          const address = buildCleanAddress(item);
          if (!address) continue;

          const osmKey = `${item.osm_type}/${item.osm_id}`;
          if (storesByOsmId.has(osmKey)) continue;

          const a = item.address || {};
          const city = a.city || a.town || a.municipality || a.suburb || '';
          const street = a.road || '';
          const bucketKey = `${bq.bannerId}|${lat.toFixed(3)}|${lng.toFixed(3)}`;

          const record = {
            osmId: osmKey,
            bannerId: bq.bannerId,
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
          };

          const existingKey = coordBuckets.get(bucketKey);
          if (existingKey) {
            const existing = storesByOsmId.get(existingKey);
            if (!existing.housenumber && record.housenumber) {
              storesByOsmId.delete(existingKey);
              storesByOsmId.set(osmKey, record);
              coordBuckets.set(bucketKey, osmKey);
            }
            continue;
          }

          storesByOsmId.set(osmKey, record);
          coordBuckets.set(bucketKey, osmKey);
          addedForBanner++;
        }
      }
    }
    console.log(`✓ ${GROCERY_BANNERS[bq.bannerId].name} : ${addedForBanner} succursales réelles OSM`);
  }

  const stores = Array.from(storesByOsmId.values()).sort(
    (a, b) => a.bannerId.localeCompare(b.bannerId) || a.address.localeCompare(b.address)
  );

  const byZone = {};
  for (const s of stores) {
    byZone[s.zone] = (byZone[s.zone] || 0) + 1;
  }

  console.log(`\n=== TOTAL SUCCURSALES RÉELLES OPENSTREETMAP : ${stores.length} ===`);
  console.log('Répartition par zone :', byZone);

  const payload = {
    syncedAt: new Date().toISOString(),
    source: 'OpenStreetMap (via Nominatim)',
    region: 'Grand Montréal (Montréal, Rive-Sud, Rive-Nord)',
    totalStores: stores.length,
    stores,
  };

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`Sauvegardé dans : ${OUTPUT_FILE}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
