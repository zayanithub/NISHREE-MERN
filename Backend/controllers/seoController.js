import BlogPost from "../models/BlogPost.js";
import Category from "../models/Category.js";
import Product from "../models/Product.js";
import { sareeCategories } from "../seed/sareeCatalogue.js";
import { buildSitemap, MAX_SITEMAP_URLS } from "../utils/sitemap.js";

const publicPaths = [
  "/",
  "/new-arrivals",
  "/atelier",
  "/find-your-drape",
  "/product_hub",
  "/blogs",
  "/shop",
  "/about",
  "/contact",
  "/faq",
  "/policies",
  "/policies/terms",
  "/policies/privacy",
  "/policies/returns",
  "/policies/shipping",
  ...sareeCategories.map((category) => `/collections/${encodeURIComponent(category.slug)}`),
];

export const getSitemap = async (req, res, next) => {
  try {
    const now = new Date();
    const productFilter = { status: "active" };
    const [activeCategories, posts] = await Promise.all([
      Category.find({ isActive: true }).select("_id slug updatedAt").lean(),
      BlogPost.find({
        status: { $in: ["published", "scheduled"] },
        publishAt: { $lte: now },
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      })
        .select("slug publishAt updatedAt")
        .sort({ publishAt: -1 })
        .limit(MAX_SITEMAP_URLS)
        .lean(),
    ]);
    const activeCategoryIds = activeCategories.map((category) => category._id);
    const products = await Product.find({
      ...productFilter,
      category: { $in: activeCategoryIds },
    })
      .select("slug updatedAt category")
      .sort({ updatedAt: -1 })
      .limit(MAX_SITEMAP_URLS)
      .lean();
    const categoriesWithProducts = new Set(
      products.map((product) => String(product.category))
    );

    const entries = [
      ...publicPaths.map((path) => ({ path })),
      ...activeCategories
        .filter((category) => categoriesWithProducts.has(String(category._id)))
        .map((category) => ({
          path: `/collections/${encodeURIComponent(category.slug)}`,
          lastmod: category.updatedAt,
        })),
      ...products.filter((product) => product.slug).map((product) => ({
        path: `/products/${encodeURIComponent(product.slug)}`,
        lastmod: product.updatedAt,
      })),
      ...posts.filter((post) => post.slug).map((post) => ({
        path: `/blogs/${encodeURIComponent(post.slug)}`,
        lastmod: post.updatedAt || post.publishAt,
      })),
    ];

    res
      .status(200)
      .type("application/xml")
      .set("Cache-Control", "public, max-age=3600, s-maxage=3600")
      .send(buildSitemap(entries));
  } catch (error) {
    return next(error);
  }
};
