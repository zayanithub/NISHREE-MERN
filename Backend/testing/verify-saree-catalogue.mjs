import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/DBconfig.js';
import Category from '../models/Category.js';
import Inventory from '../models/Inventory.js';
import Product from '../models/Product.js';
import ProductImage from '../models/ProductImage.js';
import { sareeCatalogueProducts, sareeCategories } from '../seed/sareeCatalogue.js';

const intentionallyArchivedFamilies = new Set(['NIS-EXCLUSIVE-HANDLOOM-PURE-KATAN-SILK-SAREE']);
await connectDB();
try {
  const products = await Product.find({ sku: { $in: sareeCatalogueProducts.map((product) => product.sku) } })
    .select('sku slug status primaryImage variants color colorDetails basePrice category')
    .populate('category', 'slug')
    .lean();
  const productIds = products.map((product) => product._id);
  const [inventory, images, categories, activeLegacyProducts] = await Promise.all([
    Inventory.find({ product: { $in: productIds }, inventoryType: 'product' })
      .select('product quantity reservedQuantity').lean(),
    ProductImage.find({ product: { $in: productIds } }).select('product url sortOrder isPrimary').lean(),
    Category.countDocuments({ slug: { $in: sareeCategories.map((category) => category.slug) }, isActive: true }),
    Product.countDocuments({ sku: /^NIA-(?:SAMPLE|PREVIEW|MODEL)-/, status: 'active' }),
  ]);
  const result = {
    expectedProducts: sareeCatalogueProducts.length,
    products: products.length,
    activeProducts: products.filter((product) => product.status === 'active').length,
    draftProducts: products.filter((product) => product.status === 'draft').length,
    archivedProducts: products.filter((product) => product.status === 'archived').length,
    productsWithImages: products.filter((product) => Boolean(product.primaryImage?.url)).length,
    galleryImages: images.length,
    categories: categories,
    inventoryRecords: inventory.length,
    zeroInitialStock: inventory.every((record) => record.quantity === 0 && record.reservedQuantity === 0),
    productsWithoutVariantOptions: products.every((product) => !product.variants?.length),
    activeLegacyProducts,
  };
  const sourceBySku = new Map(sareeCatalogueProducts.map((product) => [product.sku, product]));
  const productById = new Map(products.map((product) => [String(product._id), product]));
  const expectedImages = sareeCatalogueProducts.flatMap((product) => product.galleryImages.map((image) => ({
    key: `${product.sku}|${image.url}`,
    sortOrder: image.sortOrder,
    isPrimary: image.isPrimary,
  })));
  const actualImages = images.map((image) => ({
    key: `${productById.get(String(image.product))?.sku || 'missing'}|${image.url}`,
    sortOrder: image.sortOrder,
    isPrimary: image.isPrimary,
  }));
  const actualImageByKey = new Map(actualImages.map((image) => [image.key, image]));
  result.imagesMatchCatalog = expectedImages.length === actualImages.length
    && expectedImages.every((image) => {
      const savedImage = actualImageByKey.get(image.key);
      return savedImage && savedImage.sortOrder === image.sortOrder && savedImage.isPrimary === image.isPrimary;
    });
  result.productsMatchSource = products.every((product) => {
    const source = sourceBySku.get(product.sku);
    if (!source) return false;
    const expectedStatus = source.status === 'draft'
      ? 'draft'
      : intentionallyArchivedFamilies.has(source.familySku) ? 'archived' : 'active';
    return product.slug === source.slug
      && product.color === source.color
      && product.colorDetails === source.colorDetails
      && product.basePrice === source.basePrice
      && product.category?.slug === source.categorySlug
      && product.status === expectedStatus;
  });
  console.log(JSON.stringify(result, null, 2));
  const expectedDraftProducts = sareeCatalogueProducts.filter((product) => product.status === 'draft').length;
  const expectedArchivedProducts = sareeCatalogueProducts.filter((product) => intentionallyArchivedFamilies.has(product.familySku) && product.status !== 'draft').length;
  if (
    result.products !== result.expectedProducts
    || result.activeProducts !== result.expectedProducts - expectedDraftProducts - expectedArchivedProducts
    || result.draftProducts !== expectedDraftProducts
    || result.archivedProducts !== expectedArchivedProducts
    || result.productsWithImages !== result.expectedProducts
    || result.galleryImages !== sareeCatalogueProducts.reduce((total, product) => total + product.galleryImages.length, 0)
    || result.categories !== sareeCategories.length
    || result.inventoryRecords !== result.expectedProducts
    || result.activeLegacyProducts !== 0
    || !result.zeroInitialStock
    || !result.productsWithoutVariantOptions
    || !result.imagesMatchCatalog
    || !result.productsMatchSource
  ) {
    process.exitCode = 1;
  }
} finally {
  await mongoose.disconnect();
}
