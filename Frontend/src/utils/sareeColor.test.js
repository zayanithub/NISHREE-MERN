import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSareeColor, productMatchesSareeColor } from './sareeColor.js';

test('normalizes color words in mixed-case tags and slugs', () => {
  assert.deepEqual(normalizeSareeColor('Soft-BURGUNDY silk'), ['soft', 'red', 'silk']);
});

test('matches primary colors, variant colors, and color tags', () => {
  assert.equal(productMatchesSareeColor({ color: 'Deep Rose' }, 'Pink'), true);
  assert.equal(productMatchesSareeColor({ variantColors: ['Navy Blue'] }, 'Blue'), true);
  assert.equal(productMatchesSareeColor({ tags: ['cream-beige', 'handloom'] }, 'Cream / Beige'), true);
});

test('does not match unrelated product colors', () => {
  assert.equal(productMatchesSareeColor({ color: 'Emerald Green' }, 'Pink'), false);
  assert.equal(productMatchesSareeColor(null, 'Red'), false);
});
