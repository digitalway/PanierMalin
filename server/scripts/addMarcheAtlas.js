import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FILE = path.resolve(__dirname, '..', 'data', 'osmMontrealStores.json');

const d = JSON.parse(fs.readFileSync(FILE, 'utf8'));

// Coordonnées : nœud d'adresse OpenStreetMap (Nominatim) du 4265 rue Jean-Talon Est
const toAdd = [
  {
    osmId: 'node/11972764261',
    bannerId: 'atlas',
    branchName: 'Marché Atlas — Jean-Talon',
    rawName: 'Marché Atlas',
    address: '4265 Rue Jean-Talon Est, Montréal, QC, H1S 1J6',
    street: 'Rue Jean-Talon Est',
    housenumber: '4265',
    city: 'Montréal',
    postcode: 'H1S 1J6',
    lat: 45.5679094,
    lng: -73.5907922,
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
  `+${added} succursale(s) ajoutée(s). Total: ${d.totalStores} | Atlas: ${
    d.stores.filter((s) => s.bannerId === 'atlas').length
  }`
);
