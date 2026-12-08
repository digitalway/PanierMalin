import test from 'node:test';
import assert from 'node:assert/strict';

import { parseFlippPrice } from '../server/services/flippService.js';
import {
  solveExactTSP,
  optimizeShoppingPlan,
  scoreOfferRelevance,
} from '../server/services/optimizer.js';

test('parseFlippPrice gère prix simple, multi-achats (2/5$) et unités (/lb)', () => {
  const p1 = parseFlippPrice({ current_price: 4.99, post_price_text: '/lb', name: 'Poulet' });
  assert.equal(p1.unitPrice, 4.99);
  assert.equal(p1.unit, '/lb');

  const p2 = parseFlippPrice({ current_price: 5.0, pre_price_text: '2/', name: 'Fraises' });
  assert.equal(p2.unitPrice, 2.5);
  assert.equal(p2.bundleQty, 2);

  const p3 = parseFlippPrice({ price: '3 pour 6.00', name: 'Concombre' });
  assert.equal(p3.unitPrice, 2.0);
  assert.equal(p3.bundleQty, 3);
});

test('solveExactTSP trouve le circuit aller-retour optimal pour 3 arrêts', () => {
  // 0 = Maison, 1 = Est (2 km), 2 = Est-Loin (4 km), 3 = Ouest (5 km)
  const dist = [
    [0, 2, 4, 5],
    [2, 0, 2, 7],
    [4, 2, 0, 9],
    [5, 7, 9, 0],
  ];
  const dur = dist.map((row) => row.map((km) => km * 2));

  // Ordre optimal : 0 -> 1 -> 2 -> 3 -> 0 (2 + 2 + 9 + 5 = 18 km) ou inverse 0 -> 3 -> 2 -> 1 -> 0 (5 + 9 + 2 + 2 = 18 km)
  // Ordre sous-optimal : 0 -> 1 -> 3 -> 2 -> 0 (2 + 7 + 9 + 4 = 22 km)
  const res = solveExactTSP([1, 2, 3], dist, dur);
  assert.equal(res.totalDistanceKm, 18);
});

test('optimizeShoppingPlan recommande 2 magasins quand le rabais dépasse le coût de essence', () => {
  const stores = [
    { bannerId: 'maxi', bannerName: 'Maxi', branchName: 'Maxi A', address: 'A', lat: 45.5, lng: -73.5, color: '#0055A5' },
    { bannerId: 'superc', bannerName: 'Super C', branchName: 'Super C B', address: 'B', lat: 45.51, lng: -73.51, color: '#E31837' },
    { bannerId: 'iga', bannerName: 'IGA', branchName: 'IGA C', address: 'C', lat: 45.55, lng: -73.6, color: '#C8102E' },
  ];

  // Maxi et Super C sont très proches (2 km de la maison et 1 km entre eux)
  const distancesKm = [
    [0, 2, 2.5, 10],
    [2, 0, 1, 11],
    [2.5, 1, 0, 11],
    [10, 11, 11, 0],
  ];
  const durationsMin = distancesKm.map((r) => r.map((d) => d * 2));

  const enrichedBasket = [
    {
      id: 'item-1',
      label: 'Poitrine de poulet',
      category: 'viandes',
      quantity: 2,
      estimatedRegularPrice: 14,
      offersByBanner: {
        maxi: { price: 8.0, isFlyerDeal: true, isEstimatedRegular: false, displayPrice: '8.00 $', matchedName: 'Poulet' },
        iga: { price: 13.0, isFlyerDeal: true, isEstimatedRegular: false, displayPrice: '13.00 $', matchedName: 'Poulet' },
      },
    },
    {
      id: 'item-2',
      label: 'Fraises',
      category: 'fruits',
      quantity: 3,
      estimatedRegularPrice: 6,
      offersByBanner: {
        superc: { price: 2.0, isFlyerDeal: true, isEstimatedRegular: false, displayPrice: '2.00 $', matchedName: 'Fraises' },
        iga: { price: 5.5, isFlyerDeal: true, isEstimatedRegular: false, displayPrice: '5.50 $', matchedName: 'Fraises' },
      },
    },
  ];

  const result = optimizeShoppingPlan({
    enrichedBasket,
    stores,
    distancesKm,
    durationsMin,
    settings: { gasPricePerLitre: 1.65, consumptionPer100Km: 8.5, maxStores: 3 },
  });

  // Seuls les trajets qui obtiennent les 2 spéciaux sont comparables :
  // IGA seul : 2*13 + 3*5.5 = 42.50$ + 20 km d'essence
  // Maxi + Super C : 2*8 + 3*2 = 22$ + 5.5 km d'essence  -> meilleur
  assert.equal(result.bestOverall.storeCount, 2);
  assert.deepEqual(new Set(result.bestOverall.storeNames), new Set(['Maxi', 'Super C']));
  assert.equal(result.bestOverall.isComplete, true);
  assert.equal(result.bestOverall.groceryCost, 22);
  assert.equal(result.bestOverall.comparison.verdict, 'best');
  // Maxi seul n'a pas les fraises en spécial : classé « incomplet », pas « moins cher »
  assert.equal(result.bestByStoreCount[1].storeNames[0], 'IGA');
});

test('optimizeShoppingPlan recommande 1 seul magasin quand le 2e magasin est trop loin pour le rabais', () => {
  const stores = [
    { bannerId: 'maxi', bannerName: 'Maxi', branchName: 'Maxi Proche', address: 'A', lat: 45.5, lng: -73.5, color: '#0055A5' },
    { bannerId: 'superc', bannerName: 'Super C', branchName: 'Super C Loin', address: 'B', lat: 45.7, lng: -73.7, color: '#E31837' },
  ];

  // Super C est à 25 km (50 km aller-retour) -> ~7$ d'essence supplémentaire pour 1$ de rabais !
  const distancesKm = [
    [0, 2, 25],
    [2, 0, 24],
    [25, 24, 0],
  ];
  const durationsMin = distancesKm.map((r) => r.map((d) => d * 1.5));

  const enrichedBasket = [
    {
      id: 'item-1',
      label: 'Brocoli',
      category: 'legumes',
      quantity: 1,
      estimatedRegularPrice: 3.0,
      offersByBanner: {
        maxi: { price: 2.5, isFlyerDeal: true, isEstimatedRegular: false, displayPrice: '2.50 $', matchedName: 'Brocoli' },
        superc: { price: 1.5, isFlyerDeal: true, isEstimatedRegular: false, displayPrice: '1.50 $', matchedName: 'Brocoli' },
      },
    },
    {
      id: 'item-2',
      label: 'Poulet',
      category: 'viandes',
      quantity: 1,
      estimatedRegularPrice: 10.0,
      offersByBanner: {
        maxi: { price: 8.0, isFlyerDeal: true, isEstimatedRegular: false, displayPrice: '8.00 $', matchedName: 'Poulet' },
        superc: { price: 9.0, isFlyerDeal: true, isEstimatedRegular: false, displayPrice: '9.00 $', matchedName: 'Poulet' },
      },
    },
  ];

  const result = optimizeShoppingPlan({
    enrichedBasket,
    stores,
    distancesKm,
    durationsMin,
    settings: { gasPricePerLitre: 1.75, consumptionPer100Km: 9.0, maxStores: 2 },
  });

  assert.equal(result.bestOverall.storeCount, 1);
  assert.equal(result.bestOverall.storeNames[0], 'Maxi');
  assert.equal(result.bestByStoreCount[2].comparison.verdict, 'more_expensive');
});

test('scoreOfferRelevance évite les faux positifs (ex: nourriture chat ou yogourt aux fraises)', () => {
  const basketItem = { query: 'fraises', label: 'Fraises', category: 'fruits' };
  const freshStrawberries = scoreOfferRelevance(basketItem, { name: 'Fraises fraîches 454 g', category: 'fruits' });
  const strawberryYogurt = scoreOfferRelevance(basketItem, { name: 'Yogourt aux fraises Liberté', category: 'laitier' });

  assert.ok(freshStrawberries > 100);
  assert.ok(strawberryYogurt < 60);
});

test('optimizeShoppingPlan ignore les articles sans spécial et signale les spéciaux manqués', () => {
  const stores = [
    { bannerId: 'maxi', bannerName: 'Maxi', branchName: 'Maxi', address: 'A', lat: 45.5, lng: -73.5 },
    { bannerId: 'iga', bannerName: 'IGA', branchName: 'IGA', address: 'B', lat: 45.6, lng: -73.6 },
  ];
  const distancesKm = [
    [0, 2, 3],
    [2, 0, 4],
    [3, 4, 0],
  ];
  const durationsMin = distancesKm.map((r) => r.map((d) => d * 2));
  const enrichedBasket = [
    { id: 'a', label: 'Poulet', quantity: 1, offersByBanner: { maxi: { bannerName: 'Maxi', price: 8, displayPrice: '8.00 $' } } },
    { id: 'b', label: 'Fraises', quantity: 1, offersByBanner: { iga: { bannerName: 'IGA', price: 3, displayPrice: '3.00 $' } } },
    { id: 'c', label: 'Beurre', quantity: 1, offersByBanner: {} },
  ];

  // 1 magasin maximum : impossible d'avoir les 2 spéciaux
  const limited = optimizeShoppingPlan({ enrichedBasket, stores, distancesKm, durationsMin, settings: { maxStores: 1 } });
  assert.equal(limited.bestOverall.isComplete, false);
  assert.equal(limited.bestOverall.missingDeals.length, 1);
  assert.deepEqual(limited.summary.noDealItems.map((i) => i.label), ['Beurre']);

  // 2 magasins : les 2 spéciaux, le beurre n'est pas compté
  const full = optimizeShoppingPlan({ enrichedBasket, stores, distancesKm, durationsMin, settings: { maxStores: 2 } });
  assert.equal(full.bestOverall.storeCount, 2);
  assert.equal(full.bestOverall.isComplete, true);
  assert.equal(full.bestOverall.groceryCost, 11);
  assert.equal(full.summary.dealItemsCount, 2);
});
