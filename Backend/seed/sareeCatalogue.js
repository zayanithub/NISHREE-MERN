import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MAX_PRODUCT_IMAGE_COUNT } from '../config/productImageLimits.js';

const cataloguePath = fileURLToPath(new URL('../../Frontend/src/data/sareeCatalogue.json', import.meta.url));
const catalogue = JSON.parse(readFileSync(cataloguePath, 'utf8'));

export const sareeCategories = catalogue.categories;
export const sareeCatalogueProducts = catalogue.products;

export const validateSareeCatalogue = () => {
  const unique = (values) => new Set(values).size === values.length;
  const categorySlugs = new Set(sareeCategories.map((category) => category.slug));
  if (!sareeCategories.length || !sareeCatalogueProducts.length) {
    throw new Error('The sourced saree catalogue must include products and categories.');
  }
  if (!unique(sareeCategories.map((category) => category.slug))) {
    throw new Error('Catalogue category slugs must be unique.');
  }
  if (!unique(sareeCatalogueProducts.map((product) => product.sku))) {
    throw new Error('Catalogue SKUs must be unique.');
  }
  if (!unique(sareeCatalogueProducts.map((product) => product.slug))) {
    throw new Error('Catalogue slugs must be unique.');
  }
  const assignedSourceImages = sareeCatalogueProducts.flatMap((product) => product.galleryImages.map((image) => image.sourceFile));
  if (!unique(assignedSourceImages)) {
    throw new Error('Each source image must belong to exactly one product gallery.');
  }
  const familyImageIndexes = new Map();

  for (const product of sareeCatalogueProducts) {
    if (!categorySlugs.has(product.categorySlug)) {
      throw new Error(`Product ${product.sku} references an unknown category.`);
    }
    if (!product.name || !product.description || !product.shortDescription || !product.priceSource) {
      throw new Error(`Product ${product.sku} is missing sourced details.`);
    }
    if (!Number.isFinite(product.basePrice) || product.basePrice <= 0 || product.salePrice != null) {
      throw new Error(`Product ${product.sku} has an invalid or unsupported price.`);
    }
    if (!product.galleryImages.length || product.galleryImages.length > MAX_PRODUCT_IMAGE_COUNT) {
      throw new Error(`Product ${product.sku} must have between one and ${MAX_PRODUCT_IMAGE_COUNT} gallery images.`);
    }
    if (product.primaryImageUrl !== product.galleryImages[0].url) {
      throw new Error(`Product ${product.sku} primary image must match its first gallery image.`);
    }
    if (!product.tags.includes('independent-color-product')) {
      throw new Error(`Product ${product.sku} must be represented as an independent color/design listing.`);
    }
    if (product.status === 'draft' && (!product.manualReviewReason || !product.tags.includes('catalogue-manual-review'))) {
      throw new Error(`Draft product ${product.sku} must include a manual-review reason.`);
    }
    if (product.status !== 'draft' && product.manualReviewReason) {
      throw new Error(`Product ${product.sku} has a manual-review reason but is not a draft.`);
    }
    if (product.classificationImageIndexes?.length !== product.galleryImages.length) {
      throw new Error(`Product ${product.sku} image assignments do not match its gallery.`);
    }
    if (!product.familySku || !unique(product.classificationImageIndexes)
      || product.galleryImages.some((image, index) => image.sourceImageIndex !== product.classificationImageIndexes[index])) {
      throw new Error(`Product ${product.sku} contains an invalid source image classification.`);
    }
    familyImageIndexes.set(product.familySku, [
      ...(familyImageIndexes.get(product.familySku) || []),
      ...product.classificationImageIndexes,
    ]);
    if (product.tags.includes('catalogue-preview') || product.tags.includes('stock-unverified')) {
      throw new Error(`Product ${product.sku} contains a legacy preview tag.`);
    }
  }
  for (const [familySku, indexes] of familyImageIndexes) {
    const ordered = [...indexes].sort((left, right) => left - right);
    if (!unique(ordered) || ordered.some((imageIndex, index) => imageIndex !== index + 1)) {
      throw new Error(`Image classification for ${familySku} must assign every source image exactly once.`);
    }
  }
  return true;
};

validateSareeCatalogue();
