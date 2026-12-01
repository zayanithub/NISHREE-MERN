import { sareeCatalogueProducts } from '../seed/sareeCatalogue.js';

const origin = (process.env.STOREFRONT_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
const images = sareeCatalogueProducts.flatMap((product) => product.galleryImages);
const results = await Promise.all(images.map(async (image) => {
  const response = await fetch(`${origin}${image.url}`);
  const contentType = response.headers.get('content-type') || '';
  return { url: image.url, status: response.status, contentType, valid: response.ok && contentType.startsWith('image/') };
}));

const failed = results.filter((result) => !result.valid);
console.log(JSON.stringify({ checked: results.length, failed: failed.length, failures: failed }, null, 2));
if (failed.length) process.exitCode = 1;
