import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildGoogleMapsRouteUrl,
  buildShareableItineraryText,
} from '../src/utils/shareRoute.js';

const origin = {
  shortAddress: '311 Rue Saint-Charles Ouest, Longueuil',
  postalCode: 'J4H1E6',
  lat: 45.5253,
  lng: -73.5218,
};

const stops = [
  {
    order: 1,
    bannerName: 'Maxi',
    branchName: 'Maxi — Chemin de Chambly',
    address: '2655 Chemin de Chambly, Longueuil, QC, J4L 1M3',
    lat: 45.512345,
    lng: -73.471234,
    subtotal: 18.5,
    items: [{ label: 'Poitrine de poulet', quantity: 2, lineTotal: 18.5 }],
  },
  {
    order: 2,
    bannerName: 'Super C',
    branchName: 'Super C — Roland-Therrien',
    address: 'Boulevard Roland-Therrien, Longueuil, QC, J4N 1P3',
    lat: 45.541111,
    lng: -73.478888,
    subtotal: 9.0,
    items: [{ label: 'Fraises', quantity: 3, lineTotal: 9.0 }],
  },
];

test('buildGoogleMapsRouteUrl préserve le numéro civique exact (ex: 311) et les adresses des magasins', () => {
  const url = buildGoogleMapsRouteUrl(origin, stops, { roundTrip: true });
  const parsed = new URL(url);

  assert.equal(parsed.origin + parsed.pathname, 'https://www.google.com/maps/dir/');
  assert.equal(parsed.searchParams.get('api'), '1');
  assert.equal(parsed.searchParams.get('travelmode'), 'driving');
  assert.equal(
    parsed.searchParams.get('origin'),
    '311 Rue Saint-Charles Ouest, Longueuil, QC, Canada, J4H1E6'
  );
  assert.equal(
    parsed.searchParams.get('destination'),
    '311 Rue Saint-Charles Ouest, Longueuil, QC, Canada, J4H1E6'
  );
  assert.equal(
    parsed.searchParams.get('waypoints'),
    'Maxi, 2655 Chemin de Chambly, Longueuil, QC, J4L 1M3|Super C, Boulevard Roland-Therrien, Longueuil, QC, J4N 1P3'
  );
});

test('buildGoogleMapsRouteUrl gère le mode aller simple (sans retour maison)', () => {
  const url = buildGoogleMapsRouteUrl(origin, stops, { roundTrip: false });
  const parsed = new URL(url);

  assert.equal(
    parsed.searchParams.get('origin'),
    '311 Rue Saint-Charles Ouest, Longueuil, QC, Canada, J4H1E6'
  );
  assert.equal(
    parsed.searchParams.get('destination'),
    'Super C, Boulevard Roland-Therrien, Longueuil, QC, J4N 1P3'
  );
  assert.equal(
    parsed.searchParams.get('waypoints'),
    'Maxi, 2655 Chemin de Chambly, Longueuil, QC, J4L 1M3'
  );
});

test('buildGoogleMapsRouteUrl retombe sur lat,lng si aucune adresse texte n est fournie', () => {
  const url = buildGoogleMapsRouteUrl(
    { lat: 45.5253, lng: -73.5218 },
    [{ lat: 45.512345, lng: -73.471234 }],
    { roundTrip: false }
  );
  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get('origin'), '45.525300,-73.521800');
  assert.equal(parsed.searchParams.get('destination'), '45.512345,-73.471234');
});

test('buildShareableItineraryText inclut les arrêts, coûts et le lien Google Maps', () => {
  const scenario = {
    storeNames: ['Maxi', 'Super C'],
    totalCost: 28.45,
    groceryCost: 27.5,
    fuelCost: 0.95,
    totalDistanceKm: 6.8,
    drivingMinutes: 14,
    stops,
  };

  const text = buildShareableItineraryText(origin, scenario, { roundTrip: true });
  assert.match(text, /Maxi → Super C/);
  assert.match(text, /311 Rue Saint-Charles Ouest/);
  assert.match(text, /28\.45 \$/);
  assert.match(text, /https:\/\/www\.google\.com\/maps\/dir\/\?/);
});
