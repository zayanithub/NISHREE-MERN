import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';
import {
  sareeCatalogueProducts,
  sareeCategories,
  validateSareeCatalogue,
} from '../seed/sareeCatalogue.js';
import { seedSareeCatalogue } from '../seed/seedProducts.js';
import Inventory from '../models/Inventory.js';

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');
const sourceRoot = join(repositoryRoot, 'Frontend/src/assets/Products Images');
const publicProductImageRoot = join(repositoryRoot, 'Frontend/public/product-images');

async function listFiles(directory) {
  const files = [];
  async function visit(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const file = join(current, entry.name);
      if (entry.isDirectory()) await visit(file);
      else files.push(file);
    }
  }
  await visit(directory);
  return files;
}

test('catalogue contains only sourced, unique products and categories', () => {
  assert.equal(validateSareeCatalogue(), true);
  assert.equal(sareeCatalogueProducts.length, 475);
  assert.equal(sareeCategories.length, 12);
  assert.equal(new Set(sareeCatalogueProducts.map((product) => product.sku)).size, 475);
  assert.equal(new Set(sareeCatalogueProducts.map((product) => product.slug)).size, 475);
  assert.equal(sareeCatalogueProducts.filter((product) => product.status === 'draft').length, 11);
  assert.ok(sareeCatalogueProducts.every((product) => ['active', 'draft'].includes(product.status)));
  assert.ok(sareeCatalogueProducts.every((product) => !product.tags.includes('catalogue-preview')));
  assert.ok(sareeCatalogueProducts.every((product) => product.tags.includes('independent-color-product')));
  assert.ok(sareeCatalogueProducts.filter((product) => product.status === 'draft').every((product) => product.manualReviewReason));
  assert.equal(sareeCatalogueProducts.reduce((total, product) => total + product.galleryImages.length, 0), 511);
  assert.equal(new Set(sareeCatalogueProducts.flatMap((product) => product.galleryImages.map((image) => image.sourceFile))).size, 511);
  assert.equal(sareeCatalogueProducts.filter((product) => product.galleryImages.length > 1).length > 0, true);
  assert.ok(sareeCatalogueProducts.filter((product) => product.status === 'active').every((product) => product.color));
  assert.ok(sareeCatalogueProducts.every((product) => product.familySku && product.classificationImageIndexes.length === product.galleryImages.length));
  const families = new Map();
  for (const product of sareeCatalogueProducts) {
    families.set(product.familySku, [...(families.get(product.familySku) || []), product]);
  }
  assert.equal(families.size, 23);
  assert.ok([...families.values()].every((family) => family.filter((product) => product.sku === product.familySku).length === 1));
});

test('prices and descriptions reflect the paired product detail documents', async () => {
  const bySlug = new Map(sareeCatalogueProducts.map((product) => [product.slug, product]));
  assert.equal(bySlug.get('katan-soft-silk-saree').basePrice, 1200);
  assert.equal(bySlug.get('premium-siroski-fancy-saree').basePrice, 999);
  assert.equal(bySlug.get('couples-combo-special-love-edition').basePrice, 1399);
  assert.equal(bySlug.get('original-crepe-saree').basePrice, 600);
  assert.equal(bySlug.get('plain-soft-silk-saree').basePrice, 470);

  for (const product of sareeCatalogueProducts) {
    const sourcePath = join(repositoryRoot, product.sourceDocument);
    const document = (await readFile(sourcePath, 'utf8')).replace(/^\uFEFF/, '');
    const expectedDescription = document
      .split(/\r?\n/)
      .map((line) => line.replace(/\*/g, '').trim())
      .filter(Boolean)
      .join('\n');
    assert.ok(document.includes(product.priceSource), `${product.name} price must come from its source document`);
    assert.equal(product.description, expectedDescription, `${product.name} should retain every source detail`);
  }
});

test('source image scan accounts for every distinct product image', async () => {
  const sourceFiles = await listFiles(sourceRoot);
  const sourceImages = sourceFiles.filter((file) => /\.(jpe?g|png|webp|avif)$/i.test(file));
  const sourceDocuments = sourceFiles.filter((file) => file.toLowerCase().endsWith('product detials.txt'));
  assert.equal(sourceImages.length, 566);
  assert.equal(sourceDocuments.length, 24);
  assert.equal(sareeCatalogueProducts.reduce((total, product) => total + product.sourceImageCount, 0), 511);
  assert.equal(
    sareeCatalogueProducts.reduce((total, product) => total + product.galleryImages.length, 0),
    sareeCatalogueProducts.reduce((total, product) => total + product.uniqueSourceImageCount, 0),
  );

  for (const product of sareeCatalogueProducts) {
    assert.ok(product.galleryImages.length > 0 && product.galleryImages.length <= 100, product.name);
    assert.equal(product.primaryImageUrl, product.galleryImages[0].url);
    assert.equal(product.uniqueSourceImageCount, product.galleryImages.length);
    for (const image of product.galleryImages) {
      const path = join(publicProductImageRoot, image.url.replace('/product-images/', '').replaceAll('/', '\\'));
      const bytes = await readFile(path);
      assert.ok(bytes.length > 5000, `${image.url} should be optimized and non-empty`);
      assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
      assert.ok((await stat(path)).isFile());
    }
  }
});

test('every configured product source maps to an existing image file', async () => {
  for (const product of sareeCatalogueProducts) {
    for (const image of product.galleryImages) {
      const sourcePath = join(sourceRoot, image.sourceFile.replaceAll('/', '\\'));
      assert.ok((await stat(sourcePath)).isFile(), `${relative(sourceRoot, sourcePath)} should exist`);
    }
  }
});

test('catalogue seed dry run validates without connecting to MongoDB', async () => {
  const result = await seedSareeCatalogue({ dryRun: true });
  assert.deepEqual(result, {
    dryRun: true,
    categories: 12,
    products: 475,
    manualReviewProducts: 11,
    productImages: sareeCatalogueProducts.reduce((total, product) => total + product.galleryImages.length, 0),
    initialStock: 10,
  });
});

test('new inventory records start at zero units and warn below ten', () => {
  const inventory = new Inventory();
  assert.equal(inventory.quantity, 0);
  assert.equal(inventory.lowStockThreshold, 10);
});
