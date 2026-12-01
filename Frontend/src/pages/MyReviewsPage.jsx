import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ArrowRight, Eye, ImagePlus, PackageCheck, Pencil, Plus, Search, SlidersHorizontal, Sparkles, Star, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { customerApi } from '../api/customerApi';
import { normalizeApiError } from '../api/client';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import ResponsiveImage from '../components/ResponsiveImage';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { formatDate, formatPrice, productImage } from '../utils/format';

const valueId = (value) => String(value?._id || value || '');

function ReviewProductImage({ src, className, width, height, sizes }) {
  const [failed, setFailed] = useState(!src);
  if (failed) return <span className={className} aria-hidden="true"><PackageCheck size={21} /></span>;
  return <ResponsiveImage src={src} alt="" width={width} height={height} sizes={sizes} className={className} pictureClassName={className} onError={() => setFailed(true)} />;
}

function ReviewEditor({ mode, eligibleItems, initialItem, review, onClose, onSave }) {
  const [selectedItem, setSelectedItem] = useState(initialItem || eligibleItems[0] || null);
  const [rating, setRating] = useState(review?.rating || 5);
  const [title, setTitle] = useState(review?.title || '');
  const [comment, setComment] = useState(review?.comment || '');
  const [images, setImages] = useState(review?.images || []);
  const [selectedImages, setSelectedImages] = useState([]);
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef(null);
  const imagePreviewUrls = useRef(new Set());
  useDialogFocus(true, dialogRef, onClose);

  useEffect(() => () => {
    imagePreviewUrls.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const addImages = (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    if (files.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024)) {
      toast.error('Choose JPG, PNG or WebP images no larger than 2 MB each.');
      return;
    }
    if (images.length + selectedImages.length + files.length > 5) {
      toast.error('You can add up to 5 images to a review.');
      return;
    }
    setSelectedImages((current) => [...current, ...files.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      imagePreviewUrls.current.add(previewUrl);
      return { file, previewUrl };
    })]);
  };

  const removeSelectedImage = (previewUrl) => {
    URL.revokeObjectURL(previewUrl);
    imagePreviewUrls.current.delete(previewUrl);
    setSelectedImages((current) => current.filter((entry) => entry.previewUrl !== previewUrl));
  };

  const handleRatingKeyDown = (event, value) => {
    const nextRating = {
      ArrowRight: Math.min(5, value + 1),
      ArrowUp: Math.min(5, value + 1),
      ArrowLeft: Math.max(1, value - 1),
      ArrowDown: Math.max(1, value - 1),
      Home: 1,
      End: 5,
    }[event.key];
    if (!nextRating) return;
    event.preventDefault();
    setRating(nextRating);
    event.currentTarget.parentElement?.querySelector(`[data-rating="${nextRating}"]`)?.focus();
  };

  const submit = async (event) => {
    event.preventDefault();
    if (mode === 'create' && !selectedItem) {
      toast.error('Choose a delivered product to review.');
      return;
    }
    setSaving(true);
    try {
      let reviewImages = images;
      if (selectedImages.length) {
        const uploaded = await customerApi.uploadReviewImages(selectedImages.map(({ file }) => file));
        reviewImages = [...images, ...uploaded];
        setImages(reviewImages);
        selectedImages.forEach(({ previewUrl }) => {
          URL.revokeObjectURL(previewUrl);
          imagePreviewUrls.current.delete(previewUrl);
        });
        setSelectedImages([]);
      }
      const saved = await onSave({ mode, selectedItem, review, values: { rating, title: title.trim(), comment: comment.trim(), images: reviewImages } });
      if (saved) onClose();
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="modal-backdrop review-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} className="review-editor-modal" role="dialog" aria-modal="true" aria-labelledby="review-editor-title">
        <header><div><span className="eyebrow">{mode === 'create' ? 'YOUR NISHREE STORY · 01' : 'YOUR REVIEW'}</span><h2 id="review-editor-title">{mode === 'create' ? 'Write a review' : 'Edit your review'}</h2><p>A few thoughtful words can help someone find a piece they will treasure.</p></div><button className="icon-button" type="button" aria-label="Close review form" onClick={onClose}><X size={18} /></button></header>
        <form className="review-editor-form" onSubmit={(event) => void submit(event)}>
          {mode === 'create' && <div className="review-product-picker">
            <label htmlFor="review-product">The piece you received</label>
            <select id="review-product" required value={selectedItem ? `${selectedItem.orderId}:${selectedItem.productId}` : ''} onChange={(event) => setSelectedItem(eligibleItems.find((item) => `${item.orderId}:${item.productId}` === event.target.value) || null)}><option value="">Choose a delivered piece</option>{eligibleItems.map((item) => <option value={`${item.orderId}:${item.productId}`} key={`${item.orderId}:${item.productId}`}>{item.productName} · {item.orderNumber}</option>)}</select>
            {selectedItem && <div className="review-selected-product">
              <ReviewProductImage key={selectedItem.image || selectedItem.productId} src={selectedItem.image} className="review-selected-product-placeholder" width="58" height="68" sizes="58px" />
              <div><span className="eyebrow">VERIFIED DELIVERY</span><strong>{selectedItem.productName}</strong><small>{selectedItem.orderNumber}</small></div>
              <PackageCheck size={18} aria-hidden="true" />
            </div>}
          </div>}
          <fieldset className="review-rating-picker"><legend>How would you rate it?</legend><div role="radiogroup" aria-label="Star rating">{[1, 2, 3, 4, 5].map((value) => <button key={value} data-rating={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} star${value === 1 ? '' : 's'}`} tabIndex={rating === value ? 0 : -1} onKeyDown={(event) => handleRatingKeyDown(event, value)} onClick={() => setRating(value)}><Star size={25} fill={value <= rating ? 'currentColor' : 'none'} /></button>)}</div><span aria-live="polite" aria-atomic="true">{rating} out of 5 · {rating === 5 ? 'Loved it' : rating >= 4 ? 'Very happy' : rating >= 3 ? 'It was good' : rating === 2 ? 'Could be better' : 'Not for me'}</span></fieldset>
          <label htmlFor="review-title">Give your review a title <span className="optional-label">Optional</span><input id="review-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={150} placeholder="A lovely piece for special moments" /><small className="review-character-count">{title.length}/150</small></label>
          <label htmlFor="review-comment">Tell us what you think <span className="optional-label">Optional</span><textarea id="review-comment" rows={5} value={comment} onChange={(event) => setComment(event.target.value)} maxLength={2000} placeholder="How did it feel to wear? What details stood out to you?" /><small className="review-character-count">{comment.length}/2,000</small></label>
          <div className="review-image-field">
            <div><strong>Add a photo memory <span className="optional-label">Optional</span></strong><span>JPG, PNG or WebP · up to 5 photos, 2 MB each</span></div>
            <label className="review-image-upload"><ImagePlus size={16} aria-hidden="true" /> Add photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addImages} disabled={images.length + selectedImages.length >= 5} /></label>
            {(images.length > 0 || selectedImages.length > 0) && <div className="review-image-previews">{images.map((image) => <span className="review-image-preview" key={image.publicId || image.url}><img src={image.url} alt="Review attachment" /><button type="button" aria-label="Remove review image" onClick={() => setImages((current) => current.filter((item) => item !== image))}><X size={13} /></button></span>)}{selectedImages.map(({ file, previewUrl }) => <span className="review-image-preview" key={previewUrl}><img src={previewUrl} alt={`Preview of ${file.name}`} /><button type="button" aria-label={`Remove ${file.name}`} onClick={() => removeSelectedImage(previewUrl)}><X size={13} /></button></span>)}</div>}
          </div>
          <p className="review-moderation-note">Your review will be checked by our team before it appears publicly.</p>
          <div className="form-actions"><button type="submit" className="button button-primary" disabled={saving || (mode === 'create' && !selectedItem)}>{saving ? 'Saving your review…' : mode === 'create' ? 'Submit for review' : 'Save changes'} <ArrowRight size={15} /></button><button type="button" className="button button-quiet" onClick={onClose}>Not now</button></div>
        </form>
      </section>
    </div>,
    document.body,
  );
}

export default function MyReviewsPage() {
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
        productId: valueId(item.product),
        productName: item.productName || 'Nishree piece',
        image: item.image,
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
    try {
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
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
      return false;
    }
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
                <span className={`status-pill review-status-${review.status}`}>{review.status === 'pending' ? 'Awaiting moderation' : review.status === 'approved' ? 'Published' : 'Rejected'}</span>
                {review.status === 'rejected' && review.rejectionReason && <p className="review-rejection-note">{review.rejectionReason}</p>}
                {review.images?.length > 0 && <div className="review-card-images" aria-label="Review photos">{review.images.map((image) => <img key={image.publicId || image.url} src={image.url} alt="Customer review" loading="lazy" />)}</div>}
                <div className="review-card-actions">{review.product?.slug && <Link className="text-link" to={`/products/${review.product.slug}`}><Eye size={14} /> View product</Link>}<button className="text-link" type="button" onClick={() => setEditor({ mode: 'edit', review })}><Pencil size={14} /> Edit review</button><button className="remove-text" type="button" disabled={busyReview === String(review._id)} onClick={() => void remove(review)}><Trash2 size={14} /> Delete</button></div>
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
      {editor && <ReviewEditor mode={editor.mode} eligibleItems={eligibleItems} initialItem={editor.selectedItem} review={editor.review} onClose={() => setEditor(null)} onSave={save} />}
    </div>
  );
}
