import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Eye, PackageCheck, Pencil, Plus, Search, SlidersHorizontal, Sparkles, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { customerApi } from '../api/customerApi';
import { normalizeApiError } from '../api/client';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import ReviewComposer from '../components/ReviewComposer';
import ResponsiveImage from '../components/ResponsiveImage';
import { useAuth } from '../auth/useAuth';
import { formatDate, formatPrice, productImage } from '../utils/format';

const valueId = (value) => String(value?._id || value || '');

function ReviewProductImage({ src, className, width, height, sizes }) {
  const [failed, setFailed] = useState(!src);
  if (failed) return <span className={className} aria-hidden="true"><PackageCheck size={21} /></span>;
  return <ResponsiveImage src={src} alt="" width={width} height={height} sizes={sizes} className={className} pictureClassName={className} onError={() => setFailed(true)} />;
}

export default function MyReviewsPage() {
  const { user } = useAuth();
  const [reviews, setReviews] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState(null);
  const [busyReview, setBusyReview] = useState('');
  const [reviewFilter, setReviewFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [sort, setSort] = useState('newest');

  const load = useCallback(async () => {
    try {
      const [reviewData, orderData] = await Promise.all([
        customerApi.reviews({ page: 1, limit: 100 }),
        customerApi.orders({ page: 1, limit: 100 }),
      ]);
      setReviews(reviewData.reviews || []);
      setOrders(orderData.orders || []);
      setError('');
    } catch (requestError) {
      setError(normalizeApiError(requestError).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const eligibleItems = useMemo(() => {
    const reviewed = new Set(reviews.map((review) => `${valueId(review.order)}:${valueId(review.product)}`));
    return orders
      .filter((order) => order.orderStatus === 'delivered')
      .flatMap((order) => (order.items || []).map((item) => ({
        orderId: valueId(order),
        orderNumber: order.orderNumber,
        deliveredAt: order.deliveredAt ? formatDate(order.deliveredAt) : '',
        productId: valueId(item.product),
        productName: item.productName || 'Nishree piece',
        image: item.image,
        variantName: item.variantName || item.variantTitle || '',
        productSlug: item.product?.slug,
      })))
      .filter((item) => item.productId && !reviewed.has(`${item.orderId}:${item.productId}`));
  }, [orders, reviews]);
  const reviewSummary = useMemo(() => {
    const ratings = [1, 2, 3, 4, 5].map((rating) => ({
      rating,
      count: reviews.filter((review) => Number(review.rating) === rating).length,
    }));
    const average = reviews.length
      ? reviews.reduce((total, review) => total + Number(review.rating || 0), 0) / reviews.length
      : 0;
    return { average, ratings };
  }, [reviews]);
  const reviewCounts = useMemo(() => ({
    all: reviews.length,
    published: reviews.filter((review) => review.status === 'approved').length,
    pending: reviews.filter((review) => review.status === 'pending').length,
    rejected: reviews.filter((review) => review.status === 'rejected').length,
  }), [reviews]);
  const visibleReviews = useMemo(() => reviewFilter === 'all'
    ? reviews
    : reviews.filter((review) => (reviewFilter === 'published' ? review.status === 'approved' : review.status === reviewFilter)), [reviewFilter, reviews])
    .filter((review) => {
      const query = search.trim().toLocaleLowerCase();
      const searchable = `${review.product?.name || review.productName || ''} ${review.title || ''} ${review.comment || ''} ${review.order?.orderNumber || ''}`.toLocaleLowerCase();
      return (!query || searchable.includes(query)) && (ratingFilter === 'all' || Number(review.rating) === Number(ratingFilter));
    })
    .sort((first, second) => {
      const direction = sort === 'oldest' ? 1 : -1;
      return direction * (new Date(first.createdAt).getTime() - new Date(second.createdAt).getTime());
    });

  const save = async ({ mode, selectedItem, review, values }) => {
    if (mode === 'create') {
      await customerApi.createReview(selectedItem.productId, { ...values, orderId: selectedItem.orderId });
      toast.success('Review submitted for moderation.');
    } else {
      await customerApi.updateReview(review._id, values);
      toast.success('Review updated and submitted for moderation.');
    }
    setLoading(true);
    await load();
    return true;
  };

  const remove = async (review) => {
    if (!window.confirm('Delete this review? This cannot be undone.')) return;
    setBusyReview(String(review._id));
    try {
      await customerApi.deleteReview(review._id);
      setReviews((current) => current.filter((item) => String(item._id) !== String(review._id)));
      toast.success('Review deleted.');
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
    } finally {
      setBusyReview('');
    }
  };

  const openReviewEditor = (item = eligibleItems[0]) => setEditor({ mode: 'create', selectedItem: item });
  const openReviewUpdate = (review) => setEditor({
    mode: 'edit',
    review,
    selectedItem: {
      productId: valueId(review.product),
      productName: review.product?.name || review.productName || 'Nishree piece',
      image: productImage(review.product),
      productSlug: review.product?.slug,
      orderNumber: review.order?.orderNumber,
      variantName: review.variantName || '',
      deliveredAt: review.order?.deliveredAt ? formatDate(review.order.deliveredAt) : '',
    },
  });
  const writeAnotherReview = () => {
    if (eligibleItems.length) {
      setEditor({ mode: 'create', selectedItem: eligibleItems[0] });
      return;
    }
    setEditor(null);
  };

  if (editor) {
    return (
      <ReviewComposer
        key={`${editor.mode}-${editor.review?._id || editor.selectedItem?.productId || 'new'}`}
        mode={editor.mode}
        eligibleItems={eligibleItems}
        initialItem={editor.selectedItem}
        review={editor.review}
        user={user}
        onClose={() => setEditor(null)}
        onSave={save}
        onWriteAnother={writeAnotherReview}
      />
    );
  }

  return (
    <div className="page-wrap my-reviews-page">
      <div className="breadcrumbs"><Link to="/account">My account</Link><span>/</span><span>My reviews</span></div>
      <header className="account-story-page-header">
        <div><span className="eyebrow">YOUR NISHREE STORY</span><h1>My Reviews</h1><p>Your thoughts help others discover beautiful sarees.</p></div>
        {eligibleItems.length > 0 && <button type="button" className="button button-primary review-write-trigger" onClick={() => openReviewEditor()}><Plus size={16} /> Write a review <ArrowRight size={15} /></button>}
      </header>
      {!loading && !error && <section className="review-stat-grid" aria-label="Review statistics">
        <article><span>Total reviews</span><strong>{reviewCounts.all}</strong></article>
        <article><span>Published reviews</span><strong>{reviewCounts.published}</strong></article>
        <article><span>Pending reviews</span><strong>{reviewCounts.pending}</strong></article>
        <article><span>Average rating</span><strong>{reviewSummary.average.toFixed(1)} <Star size={15} fill="currentColor" aria-hidden="true" /></strong></article>
      </section>}
      {!loading && !error && reviews.length > 0 && <section className="review-controls" aria-label="Search and filter reviews">
        <label className="review-search"><Search size={16} aria-hidden="true" /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search reviews or sarees" aria-label="Search reviews or sarees" /></label>
        <label className="review-select"><SlidersHorizontal size={15} aria-hidden="true" /><span className="sr-only">Filter by rating</span><select value={ratingFilter} onChange={(event) => setRatingFilter(event.target.value)}><option value="all">All ratings</option>{[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} stars</option>)}</select></label>
        <label className="review-select"><span className="sr-only">Sort reviews</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label>
      </section>}
      {!loading && !error && reviews.length > 0 && <div className="review-filter-tabs" role="tablist" aria-label="Filter reviews">
        {[['all', 'All reviews'], ['published', 'Published'], ['pending', 'Pending'], ['rejected', 'Rejected']].map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={reviewFilter === key} className={reviewFilter === key ? 'is-active' : ''} onClick={() => setReviewFilter(key)}>{label}<span>{reviewCounts[key]}</span></button>)}
      </div>}
      {!loading && !error && reviews.length > 0 && <section className="review-summary" aria-label="Your review rating distribution">
        <div className="review-summary-average"><span>Your average rating</span><strong>{reviewSummary.average.toFixed(1)}</strong><span className="review-stars"><Star size={13} fill="currentColor" aria-hidden="true" /> {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}</span></div>
        <div className="review-rating-bars" aria-label="Rating distribution">
          {reviewSummary.ratings.slice().reverse().map(({ rating, count }) => <div className="review-rating-bar" key={rating} aria-label={`${rating} stars: ${count} reviews`}><span>{rating} stars</span><span className="review-rating-track"><span style={{ width: `${reviews.length ? count / reviews.length * 100 : 0}%` }} /></span><span>{count}</span></div>)}
        </div>
      </section>}
      {loading ? <LoadingState label="Gathering your reviews…" /> : error ? <ErrorState message={error} onRetry={() => { setLoading(true); setError(''); void load(); }} /> : visibleReviews.length ? (
        <div className="my-review-list">
          {visibleReviews.map((review) => (
            <article className="my-review-card" key={review._id}>
              <div className="my-review-product">
                {productImage(review.product) && <ResponsiveImage src={productImage(review.product)} alt="" loading="lazy" decoding="async" width="94" height="116" sizes="84px" />}
                <div><span className="eyebrow">{review.order?.orderNumber || 'Verified order'}</span>{review.product?.slug ? <Link to={`/products/${review.product.slug}`}>{review.product.name}</Link> : <strong>{review.product?.name || review.productName || 'Nishree piece'}</strong>}{review.product?.basePrice != null && <strong className="review-product-price">{formatPrice(review.product.salePrice ?? review.product.basePrice, review.product.currency)}</strong>}<small>Submitted {formatDate(review.createdAt)}</small></div>
              </div>
              <div className="my-review-copy">
                <span className="review-stars" aria-label={`${review.rating} out of 5 stars`}><Star size={14} fill="currentColor" /> {review.rating} / 5</span>
                {review.title && <h2>{review.title}</h2>}
                <p>{review.comment || 'You shared a rating for this piece.'}</p>
                {(review.tags?.length > 0 || review.fit > 0 || review.recommend != null) && <div className="my-review-details">
                  {review.fit > 0 && <span><strong>Fit</strong> {['', 'Runs small', 'A little small', 'True to size', 'A little large', 'Runs large'][review.fit]}</span>}
                  {review.recommend != null && <span><strong>Would recommend</strong> {review.recommend ? 'Yes' : 'No'}</span>}
                  {review.tags?.map((tag) => <span className="my-review-tag" key={tag}>{tag}</span>)}
                </div>}
                <span className={`status-pill review-status-${review.status}`}>{review.status === 'pending' ? 'Awaiting moderation' : review.status === 'approved' ? 'Published' : 'Rejected'}</span>
                {review.status === 'rejected' && review.rejectionReason && <p className="review-rejection-note">{review.rejectionReason}</p>}
                {review.images?.length > 0 && <div className="review-card-images" aria-label="Review photos">{review.images.map((image) => <img key={image.publicId || image.url} src={image.url} alt="Customer review" loading="lazy" />)}</div>}
                <div className="review-card-actions">{review.product?.slug && <Link className="text-link" to={`/products/${review.product.slug}`}><Eye size={14} /> View product</Link>}<button className="text-link" type="button" onClick={() => openReviewUpdate(review)}><Pencil size={14} /> Edit review</button><button className="remove-text" type="button" disabled={busyReview === String(review._id)} onClick={() => void remove(review)}><Trash2 size={14} /> Delete</button></div>
              </div>
            </article>
          ))}
        </div>
      ) : reviews.length ? <EmptyState title={`No ${reviewFilter} reviews yet.`}><span>Your reviews will appear here when their status changes.</span><button type="button" className="button button-outline" onClick={() => setReviewFilter('all')}>View all reviews</button></EmptyState> : (
        <section className="review-first-invitation" aria-labelledby="review-first-title">
          <div className="review-first-copy">
            <span className="eyebrow"><Sparkles size={14} aria-hidden="true" /> YOUR FIRST REVIEW</span>
            <h2 id="review-first-title">{eligibleItems.length ? 'Every favorite has a story.' : 'Your story starts with your next delivery.'}</h2>
            <p>{eligibleItems.length ? 'Tell us what made your saree special. Your honest review helps another customer choose with confidence.' : 'Once a saree from your order is delivered, you can share what you loved about it here.'}</p>
            {eligibleItems.length > 0 ? <>
              <span className="review-first-ready"><PackageCheck size={16} aria-hidden="true" /> {eligibleItems.length} delivered {eligibleItems.length === 1 ? 'piece is' : 'pieces are'} ready to review</span>
              <button className="button button-primary review-write-trigger" type="button" onClick={() => openReviewEditor()}><Plus size={16} /> Write your first review <ArrowRight size={15} /></button>
            </> : <Link to="/account/orders" className="button button-primary review-write-trigger">Explore my orders <ArrowRight size={15} /></Link>}
          </div>
          {eligibleItems[0] && <article className="review-first-piece">
            <ReviewProductImage key={eligibleItems[0].image || eligibleItems[0].productId} src={eligibleItems[0].image} className="review-first-piece-placeholder" width="102" height="126" sizes="(max-width: 760px) 82px, 102px" />
            <div><span className="eyebrow">A PIECE YOU RECEIVED</span><strong>{eligibleItems[0].productName}</strong><small>{eligibleItems[0].orderNumber}</small></div>
          </article>}
        </section>
      )}
    </div>
  );
}
