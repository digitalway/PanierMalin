import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categorizeItem } from '../server/data/catalogPresets.js';

test('les pommes de terre sont des légumes, pas des fruits', () => {
  assert.equal(categorizeItem('pommes de terre'), 'legumes');
  assert.equal(categorizeItem('POMMES DE TERRE RUSSET, SAC DE 10 LB'), 'legumes');
  assert.equal(categorizeItem('Pommes de terre rouges, jaunes ou trio'), 'legumes');
  assert.equal(categorizeItem('PATATES DOUCES'), 'legumes');
});

test('les pommes restent des fruits et les produits transformés de la pomme de terre sont de l’épicerie', () => {
  assert.equal(categorizeItem('POMMES EMPIRE, AMBROSIA OU GALA'), 'fruits');
  assert.equal(categorizeItem('FRITES OU POMMES DE TERRE DE SPÉCIALITÉ'), 'epicerie');
  assert.equal(categorizeItem('Tarte aux pommes'), 'epicerie');
});
