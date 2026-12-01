import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/DBconfig.js';
import Category from '../models/Category.js';
import Inventory from '../models/Inventory.js';
import Product from '../models/Product.js';
import ProductImage from '../models/ProductImage.js';
import ProductVariant from '../models/ProductVariant.js';
import { sareeCatalogueProducts, sareeCategories, validateSareeCatalogue } from './sareeCatalogue.js';

const legacyCategorySlugs = [
  'kanchipuram-silk-sarees',
  'banarasi-sarees',
  'silk-sarees',
  'cotton-sarees',
  'soft-silk-sarees',
  'organza-sarees',
  'chiffon-sarees',
  'georgette-sarees',
  'designer-festive-sarees',
];

export const seedSareeCatalogue = async ({ dryRun = false } = {}) => {
  validateSareeCatalogue();
  if (dryRun) {
    return {
      dryRun: true,
      categories: sareeCategories.length,
      products: sareeCatalogueProducts.length,
      manualReviewProducts: sareeCatalogueProducts.filter((product) => product.status === 'draft').length,
      productImages: sareeCatalogueProducts.reduce((total, product) => total + product.galleryImages.length, 0),
      initialStock: 10,
    };
  }
  if (!process.env.MONGO_URL) throw new Error('MONGO_URL is missing from the backend environment.');

  await connectDB();
  const sourceSkus = sareeCatalogueProducts.map((product) => product.sku);
  const sourceSlugs = sareeCatalogueProducts.map((product) => product.slug);
  const existingProducts = await Product.find({
    $or: [{ sku: { $in: sourceSkus } }, { slug: { $in: sourceSlugs } }],
  }).select('_id sku slug status variants').lean();
  const existingBySku = new Map(existingProducts.map((product) => [product.sku, product]));
  const existingBySlug = new Map(existingProducts.map((product) => [product.slug, product]));
  for (const source of sareeCatalogueProducts) {
    const skuMatch = existingBySku.get(source.sku);
    const slugMatch = existingBySlug.get(source.slug);
    if (skuMatch && skuMatch.slug !== source.slug) {
      throw new Error(`Refusing to overwrite ${source.sku}: its existing slug does not match the catalogue migration.`);
    }
    if (slugMatch && slugMatch.sku !== source.sku) {
      throw new Error(`Refusing to overwrite ${source.slug}: its existing SKU does not match the catalogue migration.`);
    }
  }
  const familySkus = [...new Set(sareeCatalogueProducts.map((product) => product.familySku))];
  const existingFamilies = await Product.find({ sku: { $in: familySkus } }).select('sku status variants').lean();
  const existingFamiliesBySku = new Map(existingFamilies.map((product) => [product.sku, product]));
  const productsWithVariants = existingProducts.filter((product) => product.variants?.length);
  if (productsWithVariants.length) {
    throw new Error(`Refusing to split products that still have variant relationships: ${productsWithVariants.map((product) => product.sku).join(', ')}. Migrate their inventory and order/cart references first.`);
  }
  const variantDocuments = await ProductVariant.exists({ product: { $in: existingProducts.map((product) => product._id) } });
  if (variantDocuments) {
    throw new Error('Refusing to split catalogue families while ProductVariant records still reference them. Migrate their stock and purchase references first.');
  }

  const categoryIds = new Map();
  for (const category of sareeCategories) {
    const savedCategory = await Category.findOneAndUpdate(
      { slug: category.slug },
      {
        $set: {
          name: category.name,
          description: category.description,
          image: { url: category.imageUrl, publicId: '' },
          sortOrder: category.sortOrder,
          isActive: true,
          isFeatured: false,
        },
        $setOnInsert: { slug: category.slug },
      },
      { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).select('_id slug').lean();
    categoryIds.set(category.slug, savedCategory._id);
  }

  let insertedProducts = 0;
  let updatedProducts = 0;
  for (const source of sareeCatalogueProducts) {
    const categoryId = categoryIds.get(source.categorySlug);
    if (!categoryId) throw new Error(`Missing category ${source.categorySlug} for ${source.sku}.`);
    const existingProduct = existingBySku.get(source.sku);
    const existingFamily = existingFamiliesBySku.get(source.familySku);
    const preserveArchive = existingProduct?.status === 'archived' || existingFamily?.status === 'archived';

    const productData = {
      name: source.name,
      slug: source.slug,
      sku: source.sku,
      description: source.description,
      shortDescription: source.shortDescription,
      category: categoryId,
      brand: source.brand,
      material: source.material === 'Not specified' ? '' : source.material,
      color: source.color,
      colorDetails: source.colorDetails,
      manualReviewReason: source.manualReviewReason,
      sareeLength: source.sareeLength,
      blouseIncluded: source.blouseIncluded,
      blouseType: source.blouseType,
      basePrice: source.basePrice,
      salePrice: source.salePrice,
      currency: source.currency,
      primaryImage: { url: source.primaryImageUrl, publicId: '' },
      variants: [],
      imageAltText: source.imageAltText,
      imageCredit: source.imageCredit,
      imageLicense: source.imageLicense,
      imageSourceUrl: source.imageSourceUrl,
      tags: source.tags,
      fabricCare: source.fabricCare,
      occasion: source.occasion,
      isFeatured: source.isFeatured,
      status: source.status === 'draft' ? 'draft' : preserveArchive ? 'archived' : source.status,
      seoTitle: source.name.slice(0, 70),
      seoDescription: source.shortDescription.slice(0, 200),
    };

    const product = await Product.findOneAndUpdate(
      { sku: source.sku },
      { $set: productData },
      { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).select('_id').lean();
    if (!product) throw new Error(`Could not load catalog product ${source.sku} after upsert.`);
    if (existingProduct) updatedProducts += 1;
    else insertedProducts += 1;

    const imageUrls = source.galleryImages.map((image) => image.url);
    await ProductImage.deleteMany({
      product: product._id,
      publicId: { $regex: '^legacy:nishree-catalogue:' },
      url: { $nin: imageUrls },
    });
    for (const image of source.galleryImages) {
      await ProductImage.updateOne(
        { product: product._id, url: image.url },
        {
          $set: {
            publicId: `legacy:nishree-catalogue:${source.sku}:${image.sortOrder + 1}`,
            altText: image.altText,
            sortOrder: image.sortOrder,
            isPrimary: image.isPrimary,
          },
          $setOnInsert: { product: product._id, url: image.url },
        },
        { upsert: true, runValidators: true, setDefaultsOnInsert: true },
      );
    }

    await Inventory.updateOne(
      { product: product._id, inventoryType: 'product' },
      {
        $setOnInsert: {
          quantity: 10,
          reservedQuantity: 0,
          lowStockThreshold: 10,
          lastRestockedAt: new Date(),
        },
      },
      { upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
  }

  const currentCategorySlugs = sareeCategories.map((category) => category.slug);
  const staleCategorySlugs = legacyCategorySlugs.filter((slug) => !currentCategorySlugs.includes(slug));
  const hiddenCategories = staleCategorySlugs.length
    ? await Category.updateMany({ slug: { $in: staleCategorySlugs }, isActive: true }, { $set: { isActive: false } })
    : { modifiedCount: 0 };
  const archivedProducts = await Product.updateMany(
    { sku: /^NIA-(?:SAMPLE|PREVIEW|MODEL)-/, status: { $ne: 'archived' } },
    { $set: { status: 'archived' } },
  );

  return {
    dryRun: false,
    categories: sareeCategories.length,
    productsInserted: insertedProducts,
    productsUpdated: updatedProducts,
    manualReviewProducts: sareeCatalogueProducts.filter((product) => product.status === 'draft').length,
    legacyProductsArchived: archivedProducts.modifiedCount ?? archivedProducts.nModified ?? 0,
    legacyCategoriesHidden: hiddenCategories.modifiedCount ?? hiddenCategories.nModified ?? 0,
    productImages: sareeCatalogueProducts.reduce((total, product) => total + product.galleryImages.length, 0),
    initialStock: 10,
  };
};

const isDirectRun = process.argv[1] && import.meta.url === new URL(`file:///${process.argv[1].replaceAll('\\', '/')}`).href;
if (isDirectRun) {
  const dryRun = process.argv.includes('--dry-run');
  try {
    const result = await seedSareeCatalogue({ dryRun });
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error('Saree catalogue seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  }
}
