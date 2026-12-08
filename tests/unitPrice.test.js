import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMeasure, formatUnitPrice } from '../server/services/unitPrice.js';
import { buildBasketOffersMatrix } from '../server/services/optimizer.js';

const near = (a, b) => Math.abs(a - b) < 0.01;

test('lit les formats : poids, volume, multipaquet, unités, prix au lb', () => {
  assert.ok(near(parseMeasure({ name: 'Beurre', price: 4.97, description: 'Salé. 454 g.' }).perBase, 10.95));
  assert.ok(near(parseMeasure({ name: 'LAIT 2 %', price: 8.49, description: 'CERTAINES VARIÉTÉS\n\n2 L' }).perBase, 4.245));
  assert.ok(near(parseMeasure({ name: 'BOISSONS PEPSICO, 6x222 mL', price: 10 }).perBase, 7.51));
  assert.ok(near(parseMeasure({ name: 'ŒUFS', price: 5.99, description: 'calibre gros, 18 un.' }).perBase, 0.333));
  assert.ok(near(parseMeasure({ name: 'ŒUFS COMPLIMENTS', price: 3.97, description: '12' }).perBase, 0.331));
  const lb = parseMeasure({ name: 'Côtes de porc', price: 3.99, priceText: '/lb' });
  assert.equal(lb.soldByWeight, true);
  assert.ok(near(lb.perBase, 8.8));
  assert.equal(formatUnitPrice(lb), '8,80 $/kg (3,99 $/lb)');
});

test('dans un nom à plusieurs produits, prend le format du produit cherché', () => {
  const name = 'RUTABAGAS, SAC DE 5 LB OU POMMES DE TERRE RUSSET, SAC DE 10 LB';
  assert.ok(near(parseMeasure({ name, price: 4.88 }, { queryTokens: ['pommes', 'terre'] }).size, 4.536));
  assert.ok(near(parseMeasure({ name, price: 4.88 }, { queryTokens: ['rutabagas'] }).size, 2.268));
});

test('compare les magasins au prix unitaire, pas au prix du paquet', () => {
  const stores = [
    { bannerId: 'maxi', bannerName: 'Maxi' },
    { bannerId: 'iga', bannerName: 'IGA' },
  ];
  const basket = [{ id: 'b', query: 'beurre', label: 'Beurre', category: 'laitier', quantity: 1 }];
  const catalog = [
    // Moins cher au paquet, mais 3,49 $ / 125 g = 27,92 $/kg
    { id: 'm', flippId: 1, bannerId: 'maxi', bannerName: 'Maxi', name: 'Beurre Lactantia', price: 3.49, displayPrice: '3.49 $', category: 'laitier' },
    // Plus cher au paquet, mais 4,97 $ / 454 g = 10,95 $/kg
    { id: 'i', flippId: 2, bannerId: 'iga', bannerName: 'IGA', name: 'Beurre Great Value', price: 4.97, displayPrice: '4.97 $', category: 'laitier' },
  ];
  const itemDetails = new Map([
    ['1', { description: '125 g' }],
    ['2', { description: '454 g' }],
  ]);
  const [row] = buildBasketOffersMatrix(basket, stores, new Map(), catalog, { itemDetails });
  assert.equal(row.comparison.dimension, 'mass');
  assert.ok(row.offersByBanner.iga.price < row.offersByBanner.maxi.price);
  assert.equal(row.offersByBanner.iga.unitPriceLabel.split(' (')[0], '10,95 $/kg');
});
