import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FILE = path.resolve(__dirname, '..', 'data', 'osmMontrealStores.json');

const d = JSON.parse(fs.readFileSync(FILE, 'utf8'));

const toAdd = [
  {
    osmId: 'node/11294590500',
    bannerId: 'intermarche_lagoria',
    branchName: "L'Intermarché Lagoria — Jarry",
    rawName: "L'Intermarché Lagoria Jarry",
    address: '5001 Rue Jarry Est, Saint-Léonard, Montréal, QC, H1R 1Y1',
    street: 'Rue Jarry Est',
    housenumber: '5001',
    city: 'Montréal',
    postcode: 'H1R 1Y1',
    lat: 45.58054,
    lng: -73.595293,
    zone: 'Montréal',
    source: 'osm_nominatim',
  },
  {
    osmId: 'node/11349579288',
    bannerId: 'intermarche_lagoria',
    branchName: "L'Intermarché Lagoria — Langelier",
    rawName: "L'Intermarché Lagoria Langelier",
    address: '8700 Boulevard Langelier, Saint-Léonard, Montréal, QC, H1P 3C6',
    street: 'Boulevard Langelier',
    housenumber: '8700',
    city: 'Montréal',
    postcode: 'H1P 3C6',
    lat: 45.59914,
    lng: -73.592833,
    zone: 'Montréal',
    source: 'osm_nominatim',
  },
  {
    osmId: 'node/11294540590',
    bannerId: 'intermarche_lagoria',
    branchName: "L'Intermarché Lagoria — Viau",
    rawName: "L'Intermarché Lagoria Viau",
    address: '8530 Boulevard Viau, Saint-Léonard, Montréal, QC, H1R 2T7',
    street: 'Boulevard Viau',
    housenumber: '8530',
    city: 'Montréal',
    postcode: 'H1R 2T7',
    lat: 45.582129,
    lng: -73.60336,
    zone: 'Montréal',
    source: 'osm_nominatim',
  },
  {
    osmId: 'node/11972562057',
    bannerId: 'intermarche_lagoria',
    branchName: "L'Intermarché Lagoria — Bélanger",
    rawName: "L'Intermarché Lagoria Bélanger",
    address: '5915 Rue Bélanger, Saint-Léonard, Montréal, QC, H1S 2X9',
    street: 'Rue Bélanger',
    housenumber: '5915',
    city: 'Montréal',
    postcode: 'H1S 2X9',
    lat: 45.58391,
    lng: -73.572529,
    zone: 'Montréal',
    source: 'osm_nominatim',
  },
  {
    osmId: 'node/11973344829',
    bannerId: 'intermarche_lagoria',
    branchName: "L'Intermarché Lagoria — Rivière-des-Prairies",
    rawName: "L'Intermarché Lagoria RDP",
    address: '9025 Boulevard Maurice-Duplessis, Montréal, QC, H1E 7E4',
    street: 'Boulevard Maurice-Duplessis',
    housenumber: '9025',
    city: 'Montréal',
    postcode: 'H1E 7E4',
    lat: 45.644486,
    lng: -73.573048,
    zone: 'Montréal',
    source: 'osm_nominatim',
  },
  {
    osmId: 'way/1291449907',
    bannerId: 'epilys',
    branchName: 'Marché Épilys — Pie-IX',
    rawName: 'Marché Épilys',
    address: '9204 Boulevard Pie-IX, Montréal, QC, H1Z 1L6',
    street: 'Boulevard Pie-IX',
    housenumber: '9204',
    city: 'Montréal',
    postcode: 'H1Z 1L6',
    lat: 45.580214,
    lng: -73.624667,
    zone: 'Montréal',
    source: 'osm_nominatim',
  },
  {
    osmId: 'node/11972804079',
    bannerId: 'epilys',
    branchName: "Marché Épilys — O'Brien",
    rawName: 'Marché Épilys',
    address: "1855 Avenue O'Brien, Saint-Laurent, Montréal, QC, H4L 3W5",
    street: "Avenue O'Brien",
    housenumber: '1855',
    city: 'Saint-Laurent',
    postcode: 'H4L 3W5',
    lat: 45.523684,
    lng: -73.691387,
    zone: 'Montréal',
    source: 'osm_nominatim',
  },
];

const existingIds = new Set(d.stores.map((s) => s.osmId));
let added = 0;
for (const s of toAdd) {
  if (!existingIds.has(s.osmId)) {
    d.stores.push(s);
    added++;
  }
}

d.stores.sort((a, b) => a.bannerId.localeCompare(b.bannerId) || a.address.localeCompare(b.address));
d.totalStores = d.stores.length;
d.syncedAt = new Date().toISOString();

fs.writeFileSync(FILE, JSON.stringify(d, null, 2), 'utf8');
console.log(
  `+${added} succursales ajoutées. Total: ${d.totalStores} | Lagoria: ${
    d.stores.filter((s) => s.bannerId === 'intermarche_lagoria').length
  } | Épilys: ${d.stores.filter((s) => s.bannerId === 'epilys').length}`
);
