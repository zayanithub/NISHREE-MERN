import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const frontendRoot = fileURLToPath(new URL('../', import.meta.url));
const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
const sourceRoot = path.join(frontendRoot, 'src/assets/Products Images');
const outputRoot = path.join(frontendRoot, 'public/product-images');
const outputFile = path.join(frontendRoot, 'src/data/sareeCatalogue.json');
const classificationFile = path.join(frontendRoot, 'src/data/sareeProductClassification.json');
const imageExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);

const categories = [
  { slug: 'banarasi-silk-sarees', name: 'Banarasi Silk Sarees', description: 'Katan, Paithani and Banaras silk sarees described in the supplied product details.' },
  { slug: 'cotton-sarees', name: 'Cotton Sarees', description: 'Cotton sarees including the supplied Kalyani cotton collection.' },
  { slug: 'couple-combos', name: 'Couple Combos', description: 'Coordinated saree and menswear sets described in the supplied combo details.' },
  { slug: 'party-wear-sarees', name: 'Party Wear Sarees', description: 'Fancy sarees described for party and occasion wear.' },
  { slug: 'wedding-silk-sarees', name: 'Wedding Silk Sarees', description: 'Wedding and bridal silk sarees from the supplied product collection.' },
  { slug: 'kanchipuram-silk-sarees', name: 'Kanchipuram Silk Sarees', description: 'Kanchipuram silk sarees described with woven motifs and contrast borders.' },
  { slug: 'handloom-cotton-sarees', name: 'Handloom Cotton Sarees', description: 'Khadhi and handloom cotton sarees described in the supplied product details.' },
  { slug: 'linen-cotton-sarees', name: 'Linen Cotton Sarees', description: 'Linen cotton sarees with the pallu and blouse details supplied for this collection.' },
  { slug: 'pochampally-silk-sarees', name: 'Pochampally Silk Sarees', description: 'Pochampally sarees described with Ikat print and a contrast pallu.' },
  { slug: 'silk-cotton-sarees', name: 'Silk Cotton Sarees', description: 'Silk cotton sarees described with zari details and contrast blouse pieces.' },
  { slug: 'soft-silk-sarees', name: 'Soft Silk Sarees', description: 'Soft silk sarees with the zari, pallu and fabric details supplied for each listing.' },
  { slug: 'crepe-sarees', name: 'Crepe Sarees', description: 'Crepe sarees described as soft, lightweight daily-wear pieces.' },
];

const products = [
  { directory: 'Banaras katana', name: 'Katan Soft Silk Saree', categorySlug: 'banarasi-silk-sarees', material: 'Semi-soft silk', priceSelector: 'Price :' },
  { directory: 'Banaras pure silk/B1', name: 'Exclusive Katan Paithani Silk Saree', categorySlug: 'banarasi-silk-sarees', material: 'Katan Paithani silk', priceSelector: 'Price :' },
  { directory: 'Banaras pure silk/B2', name: 'Banaras Kota Check Paithani Saree', categorySlug: 'banarasi-silk-sarees', material: 'Banaras Kota Paithani silk', priceSelector: 'Price :' },
  { directory: 'Banaras pure silk/B3', name: 'Exclusive Handloom Pure Katan Silk Saree', categorySlug: 'banarasi-silk-sarees', material: 'Handloom Katan silk', priceSelector: 'Price :' },
  { directory: 'Banaras pure silk/B4', name: 'Pure Handloom Katan Silk Saree', categorySlug: 'banarasi-silk-sarees', material: 'Handloom Katan silk', priceSelector: 'Price :' },
  { directory: 'Cotton Sarees', name: 'Trending Mercerised Cotton Saree', categorySlug: 'cotton-sarees', material: 'Mercerised cotton', priceSelector: 'Wholesale Price' },
  { directory: 'Couple combo/Couple combo 2', name: 'Couples Combo — Special Love Edition', categorySlug: 'couple-combos', material: 'Karizma silk saree with cotton shirt', priceSelector: 'COMBO PRICE' },
  { directory: 'Couple combo/Couple combo 3', name: '3D Embossed Art Silk Saree and Menswear Combo', categorySlug: 'couple-combos', material: 'Karizma silk saree', priceSelector: 'PRICE : 1500' },
  { directory: 'Couple combo/Couple combo1', duplicateOf: 'Couple combo/Couple combo 2' },
  { directory: 'Fancy Saree', name: 'Premium Siroski Fancy Saree', categorySlug: 'party-wear-sarees', material: 'Not specified', priceSelector: 'Market Selling Price' },
  { directory: 'Grand wedding Silk Pattu sarees', name: 'Grand Wedding Silk Pattu Saree', categorySlug: 'wedding-silk-sarees', material: 'Silk Pattu', priceSelector: 'Wholesale Price' },
  { directory: 'Kalyani cotton', name: 'Kalyani Cotton Saree', categorySlug: 'cotton-sarees', material: 'Cotton', priceSelector: 'Reseller Price' },
  { directory: 'Kanchi elit silk', name: 'Kanchi Celebrity Elite Silk Saree', categorySlug: 'kanchipuram-silk-sarees', material: 'Silk', priceSelector: 'Price :' },
  { directory: 'Kathi Cotton/Kathi cotton 1', name: 'Khadhi Cotton Gini Saree', categorySlug: 'handloom-cotton-sarees', material: 'Khadhi cotton', priceSelector: 'Price :' },
  { directory: 'Kathi Cotton/Kathi cotton premieum', name: 'Pure Handloom Kadhi Cotton Saree', categorySlug: 'handloom-cotton-sarees', material: 'Handloom cotton', priceSelector: 'Wholesale Price' },
  { directory: 'LINEN COTTON SAREES', name: 'Cotton Candy Linen Cotton Saree', categorySlug: 'linen-cotton-sarees', material: 'Linen cotton', priceSelector: 'PRICE 650' },
  { directory: 'SPECIAL LUXURY  MEENA VIRAOOSI & PUTTA SILK SAREE  SAMUTHRIKA BRIDAL SILK  COLLECTIONS', name: 'Samuthrika Meena Vira Oosi and Putta Bridal Silk Saree', categorySlug: 'wedding-silk-sarees', material: '75 denier silk yarn', priceSelector: 'WHOLESALE PRICE' },
  { directory: 'Silk cotton/POCHAMPALLI SILK SAREES', name: 'Fancy Pochampally Silk Saree', categorySlug: 'pochampally-silk-sarees', material: 'Silk', priceSelector: 'Wholesale Price' },
  { directory: 'Silk cotton/Silk Saree 0', name: 'Zari Butta Silk Cotton Saree', categorySlug: 'silk-cotton-sarees', material: 'Silk cotton', priceSelector: 'NEVER BEFORE PRICE' },
  { directory: 'Soft Silk/Arni soft silk', name: 'Arni Soft Silk Wedding Saree', categorySlug: 'soft-silk-sarees', material: '75D Karishma silk', priceSelector: 'Price :' },
  { directory: 'Soft Silk/Kanchi soft silk', name: 'Kanchipuram Soft Silk Saree', categorySlug: 'soft-silk-sarees', material: 'Soft silk', priceSelector: 'Price :' },
  { directory: 'Soft Silk/PREMIUM SILVER ZARI SOFT SILK SAREES', name: 'Premium Silver Zari Soft Silk Saree', categorySlug: 'soft-silk-sarees', material: 'Soft silk', priceSelector: 'Price :' },
  { directory: 'Soft Silk/Plin Soft silk', name: 'Plain Soft Silk Saree', categorySlug: 'soft-silk-sarees', material: 'Soft silk', priceSelector: 'SPECIAL PRICE' },
  { directory: 'Soft poonam', name: 'Original Crepe Saree', categorySlug: 'crepe-sarees', material: 'Crepe', priceSelector: 'Offer Price' },
];

const slugify = (value) => value
  .toLowerCase()
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

const listImages = async (directory) => {
  const found = [];
  async function visit(current) {
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await visit(fullPath);
      } else if (imageExtensions.has(path.extname(entry.name).toLowerCase())) {
        found.push(fullPath);
      }
    }
  }
  await visit(directory);
  return found.sort((left, right) => left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' }));
};

const cleanTextLines = (value) => value
  .replace(/^\uFEFF/, '')
  .split(/\r?\n/)
  .map((line) => line.replace(/\*/g, '').trim())
  .filter(Boolean);

const getPrice = (lines, selector, sourceDocument) => {
  const line = lines.find((entry) => entry.toLowerCase().includes(selector.toLowerCase()));
  if (!line) throw new Error(`Could not find the configured price "${selector}" in ${sourceDocument}.`);
  const match = line.match(/([\d][\d,]*(?:\.\d{1,2})?)/);
  if (!match) throw new Error(`Could not extract a numeric price from "${line}" in ${sourceDocument}.`);
  return { amount: Number(match[1].replaceAll(',', '')), source: line };
};

const getSareeLength = (text) => {
  const match = text.match(/(?:full\s+saree\s+)?(?:saree\s+)?(?:length|size)\s*:?\s*([\d.]+\s*m(?:trs?|eters?)?)/i)
    || text.match(/saree\s+length\s+([\d.]+\s*m(?:trs?|eters?)?)/i);
  return match?.[1]?.replace(/\s+/g, ' ').trim() || '';
};

const getOccasions = (text) => {
  const values = [
    ['Wedding', /\bwedding\b/i],
    ['Festive', /\bfestiv(?:e|al)\b/i],
    ['Party wear', /\bparty wear\b/i],
    ['Office wear', /\boffice wear\b/i],
    ['Daily wear', /\bdaily wear\b/i],
    ['Function wear', /\bfunction wear\b|\bfunctions\b/i],
  ];
  return values.filter(([, pattern]) => pattern.test(text)).map(([label]) => label);
};

const getUniqueImages = async (directory) => {
  const files = await listImages(directory);
  if (!files.length) throw new Error(`No product images found under ${path.relative(sourceRoot, directory)}.`);
  const unique = [];
  const seenHashes = new Set();
  for (const file of files) {
    const imageBytes = await readFile(file);
    const hash = createHash('sha256').update(imageBytes).digest('hex');
    await sharp(imageBytes).metadata();
    if (!seenHashes.has(hash)) {
      unique.push(file);
      seenHashes.add(hash);
    }
  }
  return { files, unique };
};

const detailDocuments = [];
async function findDetailDocuments(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) await findDetailDocuments(fullPath);
    else if (entry.name.toLowerCase() === 'product detials.txt') detailDocuments.push(fullPath);
  }
}
await findDetailDocuments(sourceRoot);
detailDocuments.sort();
if (detailDocuments.length !== products.length) {
  throw new Error(`Expected one catalogue mapping for each of the ${detailDocuments.length} detail documents.`);
}

for (const definition of products) {
  const directory = path.join(sourceRoot, ...definition.directory.split('/'));
  const sourceDocument = path.join(directory, 'Product Detials.txt');
  if (!detailDocuments.includes(sourceDocument)) {
    throw new Error(`The product mapping does not resolve to a details document: ${definition.directory}.`);
  }
}

const classifications = JSON.parse(await readFile(classificationFile, 'utf8'));
const generatedProducts = [];
for (const definition of products) {
  if (definition.duplicateOf) {
    const duplicateDirectory = path.join(sourceRoot, ...definition.directory.split('/'));
    const duplicateText = cleanTextLines(await readFile(path.join(duplicateDirectory, 'Product Detials.txt'), 'utf8')).join('\n');
    const canonicalDirectory = path.join(sourceRoot, ...definition.duplicateOf.split('/'));
    const canonicalText = cleanTextLines(await readFile(path.join(canonicalDirectory, 'Product Detials.txt'), 'utf8')).join('\n');
    const duplicateImages = await getUniqueImages(duplicateDirectory);
    const canonicalImages = await getUniqueImages(canonicalDirectory);
    const duplicateHashes = await Promise.all(duplicateImages.unique.map(async (image) => createHash('sha256').update(await readFile(image)).digest('hex')));
    const canonicalHashes = await Promise.all(canonicalImages.unique.map(async (image) => createHash('sha256').update(await readFile(image)).digest('hex')));
    if (duplicateText !== canonicalText || duplicateHashes.length !== canonicalHashes.length || duplicateHashes.some((hash) => !canonicalHashes.includes(hash))) {
      throw new Error(`Configured duplicate ${definition.directory} differs from ${definition.duplicateOf}; map it as a separate product instead.`);
    }
    console.log(`Skipped duplicate product set: ${definition.directory} matches ${definition.duplicateOf}.`);
    continue;
  }
  if (!categories.some((category) => category.slug === definition.categorySlug)) {
    throw new Error(`Unknown category ${definition.categorySlug} for ${definition.directory}.`);
  }
  const directory = path.join(sourceRoot, ...definition.directory.split('/'));
  const sourceDocumentPath = path.join(directory, 'Product Detials.txt');
  const sourceDocument = path.relative(projectRoot, sourceDocumentPath).split(path.sep).join('/');
  const text = cleanTextLines(await readFile(sourceDocumentPath, 'utf8')).join('\n');
  const lines = cleanTextLines(text);
  const price = getPrice(lines, definition.priceSelector, sourceDocument);
  const { files, unique } = await getUniqueImages(directory);
  const familySku = `NIS-${slugify(definition.name).toUpperCase()}`;
  const classification = classifications[familySku];
  if (!classification || classification.colors?.length !== unique.length) {
    throw new Error(`Image classification for ${familySku} must label all ${unique.length} unique images.`);
  }
  const manualReviewByImage = new Map();
  for (const [imageIndexes, reason] of Object.entries(classification.manualReview || {})) {
    for (const value of imageIndexes.split(',')) {
      const imageIndex = Number(value.trim());
      if (!Number.isInteger(imageIndex) || imageIndex < 1 || imageIndex > unique.length || !reason) {
        throw new Error(`Invalid manual-review image mapping for ${familySku}: ${imageIndexes}.`);
      }
      manualReviewByImage.set(imageIndex, reason);
    }
  }

  const assignedIndexes = new Set();
  const imageGroups = [];
  for (const group of classification.groups || []) {
    if (!Array.isArray(group) || group.length < 2) throw new Error(`Image groups for ${familySku} must contain multiple camera views.`);
    for (const imageIndex of group) {
      if (!Number.isInteger(imageIndex) || imageIndex < 1 || imageIndex > unique.length || assignedIndexes.has(imageIndex)) {
        throw new Error(`Image ${imageIndex} is missing or assigned more than once in ${familySku}.`);
      }
      if (manualReviewByImage.has(imageIndex)) {
        throw new Error(`Image ${imageIndex} in ${familySku} is both grouped and marked for manual review.`);
      }
      assignedIndexes.add(imageIndex);
    }
    imageGroups.push([...group].sort((left, right) => left - right));
  }
  for (let imageIndex = 1; imageIndex <= unique.length; imageIndex += 1) {
    if (!assignedIndexes.has(imageIndex)) imageGroups.push([imageIndex]);
  }
  imageGroups.sort((left, right) => left[0] - right[0]);

  const canonicalImageIndex = classification.canonical?.[0] || 1;
  const canonicalGroup = imageGroups.find((group) => group.includes(canonicalImageIndex));
  if (!canonicalGroup || canonicalGroup.some((imageIndex) => manualReviewByImage.has(imageIndex))) {
    throw new Error(`The canonical product image for ${familySku} must belong to a publishable image group.`);
  }
  const repeatedColorCount = new Map();
  for (const group of imageGroups) {
    if (group.some((imageIndex) => manualReviewByImage.has(imageIndex))) continue;
    const primaryColor = String(classification.colors[group[0] - 1] || '').split('|')[0].trim();
    if (!primaryColor) throw new Error(`Image ${group[0]} in ${familySku} needs a color label or manual-review note.`);
    repeatedColorCount.set(primaryColor.toLowerCase(), (repeatedColorCount.get(primaryColor.toLowerCase()) || 0) + 1);
  }
  const seenColorCount = new Map();
  const descriptionLines = lines;
  const shortDescription = descriptionLines.slice(0, 3).join(' ').slice(0, 500);
  for (const group of imageGroups) {
    const manualReviewReason = group.map((imageIndex) => manualReviewByImage.get(imageIndex)).find(Boolean) || '';
    const representativeIndex = group[0];
    const [primaryColorValue = '', colorDetailsValue = ''] = String(classification.colors[representativeIndex - 1] || '').split('|');
    const primaryColor = manualReviewReason ? '' : primaryColorValue.trim();
    const colorDetails = manualReviewReason ? '' : colorDetailsValue.trim();
    const isCanonical = group === canonicalGroup;
    let displayName = definition.name;
    if (manualReviewReason) {
      displayName = `${definition.name} — Image ${String(representativeIndex).padStart(2, '0')} (Review Required)`;
    } else if (!isCanonical) {
      const colorKey = primaryColor.toLowerCase();
      const colorOrdinal = (seenColorCount.get(colorKey) || 0) + 1;
      seenColorCount.set(colorKey, colorOrdinal);
      const repeatedColor = (repeatedColorCount.get(colorKey) || 0) > 1;
      displayName = `${definition.name} — ${primaryColor}${repeatedColor ? ` · Design ${String(colorOrdinal).padStart(2, '0')}` : ''}`;
    }
    const slugBase = isCanonical
      ? slugify(definition.name)
      : manualReviewReason
        ? `${slugify(definition.name)}-image-${String(representativeIndex).padStart(2, '0')}-review`
        : `${slugify(definition.name)}-${slugify(primaryColor)}${(repeatedColorCount.get(primaryColor.toLowerCase()) || 0) > 1 ? `-design-${String(seenColorCount.get(primaryColor.toLowerCase()) || 1).padStart(2, '0')}` : ''}`;
    const slug = slugBase;
    const sku = isCanonical ? familySku : `NIS-${slug.toUpperCase()}`;
    const imageDirectory = path.join(outputRoot, slug);
    await rm(imageDirectory, { recursive: true, force: true });
    await mkdir(imageDirectory, { recursive: true });
    const galleryImages = [];
    for (const [galleryIndex, imageIndex] of group.entries()) {
      const sourceImage = unique[imageIndex - 1];
      const fileName = `image-${String(galleryIndex + 1).padStart(2, '0')}.webp`;
      const url = `/product-images/${slug}/${fileName}`;
      const outputPath = path.join(imageDirectory, fileName);
      await sharp(sourceImage)
        .rotate()
        .resize({ width: 1200, height: 1600, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82, effort: 5 })
        .toFile(outputPath);
      galleryImages.push({
        url,
        sourceFile: path.relative(sourceRoot, sourceImage).split(path.sep).join('/'),
        sourceImageIndex: imageIndex,
        altText: `${displayName}${primaryColor ? ` in ${primaryColor}` : ''} product view ${galleryIndex + 1}`,
        sortOrder: galleryIndex,
        isPrimary: galleryIndex === 0,
      });
    }
    if (!(await stat(imageDirectory)).isDirectory()) throw new Error(`Could not write optimized product images for ${displayName}.`);
    const tags = [definition.categorySlug, slugify(definition.material), 'independent-color-product'];
    if (manualReviewReason) tags.push('catalogue-manual-review');
    generatedProducts.push({
      name: displayName,
      slug,
      sku,
      familySku,
      classificationImageIndexes: group,
      categorySlug: definition.categorySlug,
      description: descriptionLines.join('\n'),
      shortDescription,
      material: definition.material,
      color: primaryColor,
      colorDetails,
      sareeLength: getSareeLength(text),
      blouseIncluded: /\bblouse\b/i.test(text),
      blouseType: /\bblouse\b/i.test(text) ? 'unstitched' : 'none',
      basePrice: price.amount,
      salePrice: null,
      priceSource: price.source,
      currency: 'INR',
      primaryImageUrl: galleryImages[0].url,
      galleryImages,
      imageAltText: galleryImages[0].altText,
      imageCredit: 'Nishree Attire product imagery',
      imageLicense: 'Project asset',
      imageSourceUrl: '',
      fabricCare: lines.find((line) => /^wash care\s*:/i.test(line)) || '',
      occasion: getOccasions(text),
      tags,
      manualReviewReason,
      status: manualReviewReason ? 'draft' : 'active',
      isFeatured: false,
      brand: 'Nishree Attire',
      sourceDocument,
      sourceImageCount: galleryImages.length,
      uniqueSourceImageCount: galleryImages.length,
    });
  }
  console.log(`${definition.name}: scanned ${files.length} files, split ${unique.length} unique images into ${imageGroups.length} product records.`);
}

const usedCategories = categories.filter((category) => generatedProducts.some((product) => product.categorySlug === category.slug));
const categoryImage = new Map();
for (const product of generatedProducts) {
  if (!categoryImage.has(product.categorySlug)) categoryImage.set(product.categorySlug, product.primaryImageUrl);
}
const catalogue = {
  categories: usedCategories.map((category, index) => ({
    ...category,
    sortOrder: index + 1,
    imageUrl: categoryImage.get(category.slug),
  })),
  products: generatedProducts,
};

const skuSet = new Set();
const slugSet = new Set();
for (const product of catalogue.products) {
  if (skuSet.has(product.sku) || slugSet.has(product.slug)) {
    throw new Error(`Duplicate product identity generated for ${product.name}.`);
  }
  skuSet.add(product.sku);
  slugSet.add(product.slug);
  if (!Number.isFinite(product.basePrice) || product.basePrice <= 0 || !product.galleryImages.length) {
    throw new Error(`Invalid product price or image set for ${product.name}.`);
  }
}

const sourceImageAssignments = catalogue.products.flatMap((product) => product.galleryImages.map((image) => image.sourceFile));
if (new Set(sourceImageAssignments).size !== sourceImageAssignments.length) {
  throw new Error('A source image is assigned to more than one independent product gallery.');
}
if (catalogue.products.some((product) => !product.tags.includes('independent-color-product') || product.tags.includes('catalogue-preview'))) {
  throw new Error('Every generated product must be an independent catalog listing without preview tags.');
}

await writeFile(outputFile, `${JSON.stringify(catalogue, null, 2)}\n`);
console.log(`Wrote ${catalogue.products.length} products in ${catalogue.categories.length} categories.`);
