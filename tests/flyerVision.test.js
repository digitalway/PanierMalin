import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCatalogItem } from '../server/services/flyerVisionService.js';

const flyer = {
  pages: ['https://example.test/p1.jpg', 'https://example.test/p2.jpg'],
  validText: 'Valide du jeudi 3 décembre au mercredi 9 décembre 2026',
};

test('convertit un spécial au poids avec prix régulier', () => {
  const item = toCatalogItem(
    'atlas',
    flyer,
    { name: 'Poitrine de poulet halal', price: 4.99, bundleQty: 1, unit: '/lb', originalPrice: 6.99, category: 'viandes' },
    1,
    0
  );
  assert.equal(item.bannerName, 'Marché Atlas');
  assert.equal(item.price, 4.99);
  assert.equal(item.displayPrice, '4.99 $ /lb');
  assert.equal(item.discountPercent, 29);
  assert.equal(item.flyerPageUrl, 'https://example.test/p1.jpg');
  assert.equal(item.source, 'vision_flyer');
});

test('ramène une offre multiple au prix unitaire', () => {
  const item = toCatalogItem(
    'epilys',
    flyer,
    { name: 'Huile d’olive 1 L', price: 10, bundleQty: 2, unit: 'unité', originalPrice: null, category: 'epicerie' },
    2,
    3
  );
  assert.equal(item.price, 5);
  assert.equal(item.bundlePrice, 10);
  assert.equal(item.displayPrice, '2 / 10.00 $ (5.00 $ ch.)');
  assert.equal(item.flyerPageUrl, 'https://example.test/p2.jpg');
});

test('écarte les produits non alimentaires et les prix invalides', () => {
  const base = { name: 'X', price: 3, bundleQty: 1, unit: 'unité', originalPrice: null, category: 'epicerie' };
  assert.equal(toCatalogItem('atlas', flyer, { ...base, category: 'non_food' }, 1, 0), null);
  assert.equal(toCatalogItem('atlas', flyer, { ...base, price: 0 }, 1, 0), null);
  assert.equal(toCatalogItem('atlas', flyer, { ...base, name: '  ' }, 1, 0), null);
});
