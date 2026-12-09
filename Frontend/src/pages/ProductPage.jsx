import { useEffect, useMemo, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { ArrowRight, Check, Copy, Heart } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { catalogApi } from '../api/catalogApi';
import { customerApi } from '../api/customerApi';
import { normalizeApiError } from '../api/client';
import { useAuth } from '../auth/useAuth';
import { useCart } from '../cart/useCart';
import { useWishlist } from '../wishlist/useWishlist';
import { ErrorState, LoadingState } from '../components/States';
import ProductSection from '../components/ProductSection';
import ProductDetail from '../components/ProductDetail';
import { ShippingEstimator } from '../components/commerce/OrderExperienceBlocks';
import { formatDate, formatPrice, productImage } from '../utils/format';
import { currentCouponOffers } from '../utils/couponOffers';
import { cleanProductDescription } from '../utils/productDescription';
import { useStoreSettings } from '../settings/useStoreSettings';
import { getTamilNaduPincodeDetails } from '../utils/deliveryEstimate';
import { absoluteSiteUrl, SITE_ORIGIN, useSeoMeta } from '../utils/seo';
import { useTheme } from '../theme/ThemeContext';
import ProductReviewsBlock from '../components/ProductReviewsBlock';
import './ProductPage.css';
import './ProductDetailLuxury.css';
import '../components/ProductSection.css';

const reviewSchema = z.object({
  orderId: z.string().min(1, 'Choose the delivered order this review is for.'),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(150, 'Keep the title under 150 characters.').optional(),
  comment: z.string().trim().max(2000, 'Keep your review under 2,000 characters.').optional(),
});

const deliveryCountries = [{
  code: 'IN',
  name: 'India',
  postalLabel: 'PIN code',
  placeholder: 'Enter your 6-digit PIN code',
  pattern: /^[1-9]\d{5}$/,
  standard: [5, 10],
  express: null,
  nextDay: false,
  remote: [],
}];

const blouseOptionLabels = {
  with_blouse: 'With blouse',
  without_blouse: 'Without blouse',
  stitched_blouse: 'Stitched blouse',
};

function blouseOptionLabel(value) {
  return blouseOptionLabels[value] || String(value || '').replaceAll('_', ' ');
}

function ReviewForm({ product }) {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loadedForProduct, setLoadedForProduct] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { register, handleSubmit, formState: { errors }, reset } = useForm({ resolver: zodResolver(reviewSchema), defaultValues: { orderId: '', rating: 5, title: '', comment: '' } });

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    customerApi.orders({ page: 1, limit: 100, status: 'delivered' }).then((result) => {
      const eligible = (result.orders || []).filter((order) => order.items?.some((item) => String(item.product?._id || item.product) === String(product._id)));
      if (active) { setOrders(eligible); setLoadedForProduct(`${user.id}:${product._id}`); }
    }).catch(() => { if (active) { setOrders([]); setLoadedForProduct(`${user.id}:${product._id}`); } });
    return () => { active = false; };
  }, [user, product._id]);

  const submit = async (values) => {
    setSubmitting(true);
    try {
      await customerApi.createReview(product._id, values);
      toast.success('Thank you. Your review has been submitted for moderation.');
      reset({ orderId: '', rating: 5, title: '', comment: '' });
    } catch (error) { toast.error(normalizeApiError(error).message); }
    finally { setSubmitting(false); }
  };

  if (!user) return <div className="review-signin"><p>Purchased this piece? Sign in to share your experience after delivery.</p><Link to="/login" state={{ from: window.location.pathname }} className="text-link">Sign in to write a review <ArrowRight size={15} /></Link></div>;
  if (loadedForProduct !== `${user.id}:${product._id}`) return <LoadingState compact label="Checking eligible orders…" />;
  if (!orders.length) return <div className="review-signin"><p>Reviews are available to customers who have received this piece. Your eligible orders will appear here after delivery.</p></div>;

  return <form className="review-form" onSubmit={handleSubmit(submit)}>
    <h3>Share your experience</h3>
    <label>Delivered order<select {...register('orderId')}><option value="">Choose an order</option>{orders.map((order) => <option value={order._id} key={order._id}>{order.orderNumber} · delivered {formatDate(order.deliveredAt)}</option>)}</select>{errors.orderId && <span className="field-error">{errors.orderId.message}</span>}</label>
    <label>Your rating<select {...register('rating', { valueAsNumber: true })}><option value="5">5 — Loved it</option><option value="4">4 — Beautiful</option><option value="3">3 — Lovely</option><option value="2">2 — Could be better</option><option value="1">1 — Not for me</option></select>{errors.rating && <span className="field-error">{errors.rating.message}</span>}</label>
    <label>Review title <span className="optional-label">Optional</span><input {...register('title')} placeholder="A few words about your piece" maxLength={150} />{errors.title && <span className="field-error">{errors.title.message}</span>}</label>
    <label>Your review <span className="optional-label">Optional</span><textarea {...register('comment')} placeholder="What would you like another customer to know?" rows={4} maxLength={2000} />{errors.comment && <span className="field-error">{errors.comment.message}</span>}</label>
    <button className="button button-primary" type="submit" disabled={submitting}>{submitting ? 'Sending…' : 'Submit review'} <ArrowRight size={15} /></button>
  </form>;
}

export default function ProductPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { addItem, setDrawerOpen } = useCart();
  const { has, toggle } = useWishlist();
  const reduceMotion = useReducedMotion();
  const settings = useStoreSettings();
  const { theme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [product, setProduct] = useState(null);
  const [offers, setOffers] = useState([]);
  const [offerTime, setOfferTime] = useState(() => Date.now());
  const [offersLoading, setOffersLoading] = useState(true);
  const [offersError, setOffersError] = useState('');
  const [copiedOfferCode, setCopiedOfferCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadedSlug, setLoadedSlug] = useState('');
  const [error, setError] = useState('');
  const [activeImage, setActiveImage] = useState('');
  const [variantId, setVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsSlug, setReviewsSlug] = useState('');
  const [reviewsError, setReviewsError] = useState('');
  const [reviewSummary, setReviewSummary] = useState(null);
  const [reviewPagination, setReviewPagination] = useState(null);
  const [reviewLoadMoreLoading, setReviewLoadMoreLoading] = useState(false);
  const [reviewLoadMoreError, setReviewLoadMoreError] = useState('');
  const [relatedProducts, setRelatedProducts] = useState(null);
  const [relatedError, setRelatedError] = useState('');
  const [bestSellingProducts, setBestSellingProducts] = useState(null);
  const [bestSellingError, setBestSellingError] = useState('');
  const [similarRetry, setSimilarRetry] = useState(0);
  const [bestSellingRetry, setBestSellingRetry] = useState(0);
  const [adding, setAdding] = useState(false);
  const actionLock = useRef(false);
  const reviewLoadMoreController = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    catalogApi.product(slug, controller.signal).then((response) => {
      const found = response.product;
      setProduct(found);
      setError('');
      setRelatedProducts(null);
      setRelatedError('');
      setBestSellingProducts(null);
      setBestSellingError('');
      setQuantity(1);
      const gallery = found?.images || [];
      setActiveImage(gallery.find((image) => image.isPrimary)?.url || gallery[0]?.url || productImage(found));
      setVariantId('');
      setLoadedSlug(slug);
    }).catch((fetchError) => { if (fetchError.name !== 'CanceledError') { setError(fetchError.response?.data?.message || 'We could not find this piece.'); setLoadedSlug(slug); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [slug]);

  useEffect(() => {
    const controller = new AbortController();
    catalogApi.offers(controller.signal)
      .then((response) => {
        setOffers(Array.isArray(response.offers) ? response.offers : []);
        setOfferTime(Date.now());
        setOffersError('');
      })
      .catch((requestError) => {
        if (requestError.name !== 'CanceledError') {
          setOffersError(requestError.response?.data?.message || 'Current offers could not be loaded.');
        }
      })
      .finally(() => { if (!controller.signal.aborted) setOffersLoading(false); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!product?.category?.slug) return undefined;
    const controller = new AbortController();
    catalogApi.products({ page: 1, limit: 10, category: product.category.slug, sort: 'newest' }, controller.signal)
      .then((response) => {
        setRelatedProducts((response.products || []).filter((item) => String(item._id) !== String(product._id)).slice(0, 8));
        setRelatedError('');
      })
      .catch((requestError) => {
        if (requestError.name !== 'CanceledError') {
          setRelatedProducts([]);
          setRelatedError(normalizeApiError(requestError).message);
        }
      })
    return () => controller.abort();
  }, [product, similarRetry]);

  useEffect(() => {
    if (!product) return undefined;
    const controller = new AbortController();
    catalogApi.bestSellers({ limit: 10 }, controller.signal)
      .then((response) => {
        setBestSellingProducts((response.products || [])
          .filter((item) => String(item._id) !== String(product._id))
          .slice(0, 8));
        setBestSellingError('');
      })
      .catch((requestError) => {
        if (requestError.name !== 'CanceledError') {
          setBestSellingProducts([]);
          setBestSellingError(normalizeApiError(requestError).message);
        }
      });
    return () => controller.abort();
  }, [product, bestSellingRetry]);

  useEffect(() => {
    const controller = new AbortController();
    reviewLoadMoreController.current?.abort();
    reviewLoadMoreController.current = null;
    catalogApi.reviews(slug, { page: 1, limit: 100 }, controller.signal).then((response) => {
      const result = response.data || {};
      setReviews(result.reviews || []);
      setReviewSummary(result.summary || null);
      setReviewPagination(result.pagination || null);
      setReviewsError('');
      setReviewLoadMoreError('');
      setReviewLoadMoreLoading(false);
      setReviewsSlug(slug);
    }).catch((requestError) => {
      if (!controller.signal.aborted) {
        setReviews([]);
        setReviewSummary(null);
        setReviewPagination(null);
        setReviewLoadMoreError('');
        setReviewLoadMoreLoading(false);
        setReviewsError(normalizeApiError(requestError).message);
        setReviewsSlug(slug);
      }
    }).finally(() => { if (!controller.signal.aborted) setReviewsLoading(false); });
    return () => {
      controller.abort();
      reviewLoadMoreController.current?.abort();
    };
  }, [slug]);

  const loadMoreReviews = async () => {
    if (
      reviewLoadMoreController.current
      || !reviewPagination
      || reviewPagination.page >= reviewPagination.totalPages
    ) return;

    const controller = new AbortController();
    reviewLoadMoreController.current = controller;
    const page = reviewPagination.page + 1;
    setReviewLoadMoreLoading(true);
    setReviewLoadMoreError('');

    try {
      const response = await catalogApi.reviews(slug, { page, limit: 100 }, controller.signal);
      if (controller.signal.aborted) return;
      const result = response.data || {};
      setReviews((current) => [...current, ...(result.reviews || [])]);
      setReviewPagination(result.pagination || { ...reviewPagination, page });
      if (result.summary) setReviewSummary(result.summary);
    } catch (requestError) {
      if (!controller.signal.aborted) setReviewLoadMoreError(normalizeApiError(requestError).message);
    } finally {
      if (!controller.signal.aborted) {
        reviewLoadMoreController.current = null;
        setReviewLoadMoreLoading(false);
      }
    }
  };

  const productVariants = useMemo(
    () => product?.tags?.includes('independent-color-product') ? [] : product?.variants || [],
    [product],
  );
  const variantPresentation = useMemo(() => {
    if (!productVariants.length) return { colors: [], sizes: [], selectionOptions: [], sizeLabel: 'Size' };

    const hasColorSwatches = productVariants.every((variant) => variant.color && variant.colorCode);
    if (hasColorSwatches) {
      const colorsByName = new Map();
      productVariants.forEach((variant) => {
        if (!colorsByName.has(variant.color)) {
          colorsByName.set(variant.color, { name: variant.color, color: variant.colorCode });
        }
      });
      const sizes = [...new Set(productVariants.map((variant) => (
        blouseOptionLabel(variant.blouseOption) || variant.name
      )))];
      return {
        colors: [...colorsByName.values()],
        sizes,
        sizeLabel: 'Blouse option',
        selectionOptions: productVariants.map((variant) => ({
          color: variant.color,
          size: blouseOptionLabel(variant.blouseOption) || variant.name,
          variantId: String(variant._id),
          image: variant.image?.url || '',
        })),
      };
    }

    const options = productVariants.map((variant) => ({
      color: '',
      size: [variant.name, blouseOptionLabel(variant.blouseOption)].filter(Boolean).join(' · '),
      variantId: String(variant._id),
      image: variant.image?.url || '',
    }));
    return {
      colors: [],
      sizes: [...new Set(options.map((option) => option.size))],
      sizeLabel: 'Available option',
      selectionOptions: options,
    };
  }, [productVariants]);
  const selectedVariant = useMemo(() => productVariants.find((variant) => String(variant._id) === String(variantId)), [productVariants, variantId]);
  const currentOffers = useMemo(() => currentCouponOffers(offers, offerTime), [offers, offerTime]);
  const images = useMemo(() => {
    const values = [
      ...(product?.primaryImage?.url ? [{ ...product.primaryImage, altText: product.imageAltText, isPrimary: true }] : []),
      ...(product?.images || []),
      ...productVariants.map((variant) => variant.image?.url ? variant.image : null).filter(Boolean),
    ];
    const seen = new Set();
    return values.filter((image) => {
      if (!image?.url || seen.has(image.url)) return false;
      seen.add(image.url);
      return true;
    });
  }, [product, productVariants]);
  const showGalleryImage = (imageUrlOrIndex) => {
    const image = typeof imageUrlOrIndex === 'number'
      ? images[imageUrlOrIndex]
      : images.find((entry) => entry.url === imageUrlOrIndex);
    if (!image) return;
    setActiveImage(image.url);
  };
  const currentPrice = selectedVariant?.finalPrice ?? Number(product?.salePrice ?? product?.basePrice ?? 0) + Number(selectedVariant?.priceAdjustment ?? 0);
  const listPrice = Number(product?.basePrice || 0) + Number(selectedVariant?.priceAdjustment || 0);
  const savings = listPrice > currentPrice ? listPrice - currentPrice : 0;
  const savingsPercent = savings ? Math.round(savings / listPrice * 100) : 0;
  const rawAvailableQuantity = selectedVariant?.availableQuantity ?? product?.availableQuantity;
  const availableQuantity = Number.isFinite(Number(rawAvailableQuantity))
    ? Math.max(0, Number(rawAvailableQuantity))
    : 0;
  const maximumQuantity = Math.min(99, availableQuantity);
  const isLowStock = availableQuantity > 0 && availableQuantity < 10;
  const hasKnownAvailability = rawAvailableQuantity !== undefined
    && rawAvailableQuantity !== null
    && String(rawAvailableQuantity).trim() !== ''
    && Number.isFinite(Number(rawAvailableQuantity))
    && Number(rawAvailableQuantity) >= 0;
  const isSaved = product ? has(product._id) : false;
  const aboutDescription = cleanProductDescription(product?.description);
  const productDescription = product
    ? product.seoDescription || product.shortDescription || product.description
    : 'Explore saree details, fabric and availability at Nishree Attire.';
  const productStructuredData = useMemo(() => {
    if (!product) return undefined;
    const price = Number(product.salePrice ?? product.basePrice);
    const currency = String(product.currency || 'INR').toUpperCase();
    const imageUrls = images.map((image) => absoluteSiteUrl(image.url)).filter(Boolean);
    const productData = {
      '@type': 'Product',
      name: product.name,
      ...(productDescription ? { description: productDescription } : {}),
      ...(product.sku ? { sku: product.sku } : {}),
      ...(imageUrls.length ? { image: imageUrls } : {}),
      ...(product.category?.name ? { category: product.category.name } : {}),
      material: product.material || undefined,
      color: product.color || undefined,
      brand: {
        '@type': 'Brand',
        name: product.brand || 'Nishree Attire',
      },
      ...(Number.isFinite(price) && price >= 0 && /^[A-Z]{3}$/.test(currency) ? {
        offers: {
          '@type': 'Offer',
          url: `${SITE_ORIGIN}/products/${encodeURIComponent(product.slug)}`,
          priceCurrency: currency,
          price,
          ...(hasKnownAvailability ? {
            availability: availableQuantity > 0
              ? 'https://schema.org/InStock'
              : 'https://schema.org/OutOfStock',
          } : {}),
          itemCondition: 'https://schema.org/NewCondition',
        },
      } : {}),
    };
    const ratingValue = Number(reviewSummary?.averageRating);
    const reviewCount = Number(reviewSummary?.reviewCount);
    if (Number.isFinite(ratingValue) && ratingValue >= 1 && ratingValue <= 5 && Number.isInteger(reviewCount) && reviewCount > 0) {
      productData.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue,
        reviewCount,
      };
    }

    const breadcrumbItems = [
      { name: 'Home', item: `${SITE_ORIGIN}/` },
      { name: 'Shop', item: `${SITE_ORIGIN}/shop` },
      ...(product.category?.name && product.category?.slug ? [{
        name: product.category.name,
        item: `${SITE_ORIGIN}/collections/${encodeURIComponent(product.category.slug)}`,
      }] : []),
      { name: product.name, item: `${SITE_ORIGIN}/products/${encodeURIComponent(product.slug)}` },
    ];

    return {
      '@context': 'https://schema.org',
      '@graph': [
        productData,
        {
          '@type': 'BreadcrumbList',
          itemListElement: breadcrumbItems.map((item, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: item.name,
            item: item.item,
          })),
        },
      ],
    };
  }, [availableQuantity, hasKnownAvailability, images, product, productDescription, reviewSummary]);

  useSeoMeta({
    title: product
      ? `${product.seoTitle || product.name} | Nishree Attire`
      : 'Saree Details | Nishree Attire',
    description: productDescription,
    path: `/products/${encodeURIComponent(product?.slug || slug)}`,
    image: images[0]?.url || '/homepage-images/saree-flatlay.jpg',
    type: 'product',
    robots: !product ? 'noindex,follow' : 'index,follow',
    structuredData: productStructuredData,
  });

  useEffect(() => {
    const nextExpiry = currentOffers
      .reduce((soonest, offer) => Math.min(soonest, Date.parse(offer.expiresAt)), Infinity);
    if (!Number.isFinite(nextExpiry)) return undefined;
    const timer = window.setTimeout(() => setOfferTime(Date.now()), Math.max(0, nextExpiry - offerTime + 10));
    return () => window.clearTimeout(timer);
  }, [currentOffers, offerTime]);

  useEffect(() => {
    if (!copiedOfferCode) return undefined;
    const timer = window.setTimeout(() => setCopiedOfferCode(''), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedOfferCode]);

  const copyOfferCode = async (code) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable.');
      await navigator.clipboard.writeText(code);
      setCopiedOfferCode(code);
      toast.success(`Coupon code ${code} copied.`);
    } catch {
      toast.error('Could not copy this code. Please select it and copy manually.');
    }
  };

  const animateProductToBag = async () => {
    if (reduceMotion) return;
    const source = document.querySelector('.product-gallery-stage img');
    const bag = document.querySelector('.bag-link svg');
    if (!(source instanceof HTMLImageElement) || !bag) return;

    const from = source.getBoundingClientRect();
    const to = bag.getBoundingClientRect();
    if (!from.width || !from.height || !to.width || !to.height) return;

    const deltaX = to.left + to.width / 2 - (from.left + from.width / 2);
    const deltaY = to.top + to.height / 2 - (from.top + from.height / 2);
    const flyingImage = source.cloneNode(false);
    flyingImage.alt = '';
    flyingImage.setAttribute('aria-hidden', 'true');
    Object.assign(flyingImage.style, {
      position: 'fixed',
      left: `${from.left}px`,
      top: `${from.top}px`,
      width: `${from.width}px`,
      height: `${from.height}px`,
      margin: '0',
      zIndex: '1200',
      objectFit: 'cover',
      borderRadius: '4px',
      pointerEvents: 'none',
      transformOrigin: 'center center',
      boxShadow: '0 12px 32px rgba(30, 12, 8, 0.24)',
    });
    document.body.appendChild(flyingImage);

    try {
      await animate(flyingImage, {
        x: [0, deltaX * 0.55, deltaX],
        y: [0, deltaY * 0.45, deltaY],
        scale: [1, 0.68, Math.min(to.width / from.width, to.height / from.height)],
        rotate: [0, 7, 0],
        opacity: [1, 1, 0],
      }, { duration: 0.68, ease: [0.22, 0.72, 0.24, 1] });
      await animate(bag, { scale: [1, 1.22, 1], y: [0, -4, 0] }, { duration: 0.32, ease: 'easeOut' });
    } finally {
      flyingImage.remove();
    }
  };

  const save = async () => {
    if (!user) { navigate('/login', { state: { from: `${location.pathname}${location.search}` } }); return; }
    try { await toggle(product._id); } catch { /* Wishlist provider reports the failed request. */ }
  };
  const addToBag = async (goToCheckout = false, requestedQuantity = quantity) => {
    if (productVariants.length && !selectedVariant) { toast.info('Please choose an available option first.'); return false; }
    if (actionLock.current) return false;
    actionLock.current = true;
    setAdding(true);
    try {
      await addItem(product._id, requestedQuantity, selectedVariant?._id, { openDrawer: false });
      if (goToCheckout) {
        setDrawerOpen(false);
        navigate('/checkout');
      } else {
        try {
          await animateProductToBag();
        } catch (animationError) {
          console.error('Could not animate the product into the bag:', animationError);
        }
        setDrawerOpen(true);
      }
      return true;
    }
    catch (addError) { toast.error(normalizeApiError(addError).message); return false; }
    finally { actionLock.current = false; setAdding(false); }
  };

  if (loading || loadedSlug !== slug) return <div className="page-loading"><LoadingState label="Unfolding the details…" /></div>;
  if (error || !product) return <div className="page-wrap"><ErrorState message={error || 'This piece is no longer available.'} onRetry={() => window.location.reload()} /></div>;

  return <div className="page-wrap product-detail-page">
    <ProductDetail
      key={product._id}
      breadcrumb={['Home', product.category?.name || 'Shop', product.name]}
      breadcrumbLinks={['/', product.category?.slug ? `/collections/${product.category.slug}` : '/shop']}
      title={product.name}
      brandLabel={product.brand || 'Nishree Attire'}
      sku={product.sku}
      rating={reviewSummary?.averageRating || 0}
      reviewCount={reviewSummary?.reviewCount}
      price={formatPrice(currentPrice, product.currency)}
      compareAtPrice={listPrice > currentPrice ? formatPrice(listPrice, product.currency) : undefined}
      priceNote={savings > 0 ? `${savingsPercent}% off · Save ${formatPrice(savings, product.currency)}` : undefined}
      description={product.shortDescription || product.seoDescription || aboutDescription || ''}
      longDescription={aboutDescription || product.shortDescription || product.seoDescription || ''}
      reviewsBody={(
        <div className="product-detail-block__reviews">
          <section className="customer-reviews" id="customer-reviews" aria-label="Customer reviews">
            <div className="reviews-layout">
              <div className="reviews-list">
                {reviewsLoading || reviewsSlug !== slug
                  ? <LoadingState compact label="Gathering customer reviews…" />
                  : reviewsError
                    ? <ErrorState message={reviewsError} />
                    : <ProductReviewsBlock
                      key={slug}
                      product={product.name}
                      reviews={reviews}
                      summary={reviewSummary}
                      pageSize={4}
                      hasMore={Boolean(reviewPagination && reviewPagination.page < reviewPagination.totalPages)}
                      loadingMore={reviewLoadMoreLoading}
                      loadMoreError={reviewLoadMoreError}
                      onLoadMore={loadMoreReviews}
                      theme={theme}
                    />}
              </div>
              <ReviewForm product={product} />
            </div>
          </section>
        </div>
      )}
      gallery={images.map((image) => ({
        src: image.url,
        alt: image.altText || product.imageAltText || product.name,
      }))}
      imageCredit={undefined}
      imageSourceUrl={product.imageSourceUrl}
      activeImage={activeImage || selectedVariant?.image?.url}
      onImageChange={showGalleryImage}
      colors={variantPresentation.colors}
      sizes={variantPresentation.sizes}
      sizeLabel={variantPresentation.sizeLabel}
      selectionOptions={variantPresentation.selectionOptions}
      defaultColorIndex={productVariants.length ? -1 : 0}
      defaultSizeIndex={productVariants.length ? -1 : 0}
      quantity={quantity}
      maxQuantity={maximumQuantity}
      loading={adding}
      disabled={availableQuantity < 1 || Boolean(productVariants.length && !selectedVariant)}
      availability={availableQuantity > 0
        ? isLowStock ? `Only ${availableQuantity} left` : `${availableQuantity} available`
        : 'Currently out of stock — contact us to check availability.'}
      availabilityState={availableQuantity < 1 ? 'unavailable' : isLowStock ? 'low-stock' : 'available'}
      onSelectionChange={({ variantId: nextVariantId, quantity: nextQuantity }) => {
        setVariantId(nextVariantId);
        setQuantity(nextQuantity);
      }}
      onAddToCart={({ quantity: nextQuantity }) => addToBag(false, nextQuantity)}
      favoriteAction={(
        <button
          type="button"
          className={`icon-button detail-heart${isSaved ? ' is-saved' : ''}`}
          onClick={save}
          aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
          aria-pressed={isSaved}
          title={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
        >
          <Heart size={19} fill={isSaved ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      )}
      offerContent={(
        <section className="product-offers" aria-labelledby="product-offers-heading">
          <div className="product-offers-heading">
            <div className="product-offers-heading-copy">
              <h2 id="product-offers-heading">Available offers</h2>
              <p>Copy a code to use at checkout. Check each offer&apos;s terms before applying.</p>
            </div>
            <span
              className="product-offer-count"
              aria-label={offersLoading ? 'Loading offers' : `${currentOffers.length} ${currentOffers.length === 1 ? 'offer' : 'offers'}`}
            >
              {offersLoading ? '…' : currentOffers.length}
            </span>
          </div>
          {offersLoading ? <p className="product-offers-status" role="status">Checking current offers…</p>
            : offersError ? <p className="product-offers-status is-error" role="alert">{offersError}</p>
              : currentOffers.length ? (
                <>
                  <div className="product-offer-list">
                    {currentOffers.map((offer) => {
                      const copied = copiedOfferCode === offer.code;
                      const discountValue = offer.discountType === 'percentage'
                        ? `${offer.discountValue}%`
                        : formatPrice(offer.discountValue, product.currency);
                      return (
                        <article className="product-offer-card" key={offer.code} aria-label={`${offer.code} coupon offer`}>
                          <div className="product-offer-discount">
                            <strong>{discountValue}</strong>
                            <span>OFF</span>
                          </div>
                          <div className="product-offer-details">
                            <div className="product-offer-code-row">
                              <strong className="product-offer-code">{offer.code}</strong>
                              {offer.isRestricted && <span className="product-offer-restriction">Eligible items</span>}
                            </div>
                            <p className="product-offer-description">
                              {offer.description || 'Use at checkout on eligible orders.'}
                            </p>
                            <div className="product-offer-terms">
                              {Number(offer.minimumOrderValue) > 0 && (
                                <span>Min. order {formatPrice(offer.minimumOrderValue, product.currency)}</span>
                              )}
                              {offer.discountType === 'percentage' && Number(offer.maxDiscount) > 0 && (
                                <span>Up to {formatPrice(offer.maxDiscount, product.currency)} off</span>
                              )}
                              {offer.expiresAt && <span>Ends {formatDate(offer.expiresAt)}</span>}
                            </div>
                          </div>
                          <button
                            className={`product-offer-copy${copied ? ' is-copied' : ''}`}
                            type="button"
                            onClick={() => void copyOfferCode(offer.code)}
                            aria-label={copied ? `Coupon code ${offer.code} copied` : `Copy coupon code ${offer.code}`}
                          >
                            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                            <span>{copied ? 'Copied' : 'Copy code'}</span>
                          </button>
                        </article>
                      );
                    })}
                  </div>
                  <p className="product-offers-note">Final coupon eligibility is checked against your bag at checkout.</p>
                </>
              ) : <p className="product-offers-status">There are no current offers. Check back soon.</p>}
        </section>
      )}
      secondaryAction={(
        <button
          type="button"
          className="product-detail-block__buy-now"
          onClick={() => void addToBag(true, quantity)}
          disabled={adding || availableQuantity < 1 || Boolean(productVariants.length && !selectedVariant)}
        >
          Buy now <ArrowRight size={15} aria-hidden="true" />
        </button>
      )}
      deliveryContent={(
        <ShippingEstimator
          countries={deliveryCountries}
          subtotal={currentPrice * quantity}
          currency={product.currency}
          store={{ name: settings.storeName, address: settings.businessAddress }}
          theme={theme}
          resolvePostal={(postal) => {
            const details = getTamilNaduPincodeDetails(postal);
            if (!details) {
              return {
                available: false,
                message: `We couldn’t verify delivery for PIN code ${postal} in our Tamil Nadu directory. Contact us to confirm.`,
              };
            }
            return {
              available: true,
              region: details.isChennai ? 'Chennai' : 'Tamil Nadu',
              days: details.isChennai ? [3, 4] : [5, 10],
            };
          }}
        />
      )}
      specs={[
        ...(product.color ? [{ label: 'Colour', value: product.color }] : []),
        ...(product.colorDetails ? [{ label: 'Design detail', value: product.colorDetails }] : []),
        ...(product.material ? [{ label: 'Fabric', value: product.material }] : []),
        ...(product.sareeLength ? [{ label: 'Saree length', value: product.sareeLength }] : []),
        ...(product.blouseIncluded ? [{
          label: 'Blouse',
          value: product.blouseType === 'stitched'
            ? 'Stitched blouse'
            : product.blouseType === 'unstitched'
              ? 'Unstitched blouse piece'
              : 'Included',
        }] : []),
      ]}
      theme={theme}
      accentColor="var(--pdp-accent)"
    />

    <div className="product-detail-page__after-detail">
      <div className="product-detail-divider" />
      {product.fabricCare && <details className="detail-accordion"><summary>Care instructions</summary><p>{product.fabricCare}</p></details>}
      {product.occasion?.length > 0 && <details className="detail-accordion"><summary>Occasions</summary><p>{product.occasion.join(' · ')}</p></details>}
      <details className="detail-accordion"><summary>Shipping and returns</summary><p>{settings.policies?.shipping?.content || 'Please contact us to confirm dispatch and delivery details.'} <Link to="/policies/returns">Read the return and exchange policy.</Link></p></details>
    </div>
    {product.category?.slug && (
      <ProductSection
        title="You may also like"
        kicker="Discover more from Nishree"
        link={`/collections/${product.category.slug}`}
        linkText="View the collection"
        tabs={[
          {
            id: 'similar',
            label: 'Similar sarees',
            products: relatedProducts || [],
            loading: relatedProducts === null,
            error: relatedError,
            onRetry: () => {
              setRelatedError('');
              setRelatedProducts(null);
              setSimilarRetry((retry) => retry + 1);
            },
          },
          {
            id: 'bestsellers',
            label: 'Bestsellers',
            products: (bestSellingProducts || [])
              .filter((item) => String(item._id) !== String(product._id)
                && !(relatedProducts || []).some((similar) => String(similar._id) === String(item._id)))
              .slice(0, 8),
            loading: bestSellingProducts === null,
            error: bestSellingError,
            onRetry: () => {
              setBestSellingError('');
              setBestSellingProducts(null);
              setBestSellingRetry((retry) => retry + 1);
            },
          },
        ]}
      />
    )}
  </div>;
}
