import test from 'node:test';
import assert from 'node:assert/strict';
import { getCloudinaryResponsiveSources } from './cloudinaryImage.js';

test('creates responsive Cloudinary URLs without cropping saree images', () => {
  const sources = getCloudinaryResponsiveSources(
    'https://res.cloudinary.com/example/image/upload/v1234/catalog/saree.jpg',
    700,
  );

  assert.ok(sources);
  assert.match(sources.srcSet, /f_auto,q_auto,c_limit,w_320/);
  assert.match(sources.srcSet, /f_auto,q_auto,c_limit,w_1280/);
  assert.match(sources.srcSet, / 1280w/);
  assert.equal(sources.src.includes('c_fill'), false);
});

test('bounds small image variants and skips unsupported or signed URLs', () => {
  const thumbnail = getCloudinaryResponsiveSources(
    'https://res.cloudinary.com/example/image/upload/v1234/catalog/saree.jpg',
    110,
  );
  assert.match(thumbnail.srcSet, / 220w/);
  assert.doesNotMatch(thumbnail.srcSet, / 320w/);

  assert.equal(
    getCloudinaryResponsiveSources('https://images.example.com/saree.jpg', 700),
    null,
  );
  assert.equal(
    getCloudinaryResponsiveSources(
      'https://res.cloudinary.com/example/image/upload/s--signed--/v1234/catalog/saree.jpg',
      700,
    ),
    null,
  );
});
