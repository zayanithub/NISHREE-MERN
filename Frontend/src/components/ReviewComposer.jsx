import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, BadgeCheck, Check, ImagePlus, PackageCheck, Sparkles, Star, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { customerApi } from '../api/customerApi';
import { normalizeApiError } from '../api/client';
import ResponsiveImage from './ResponsiveImage';
import '../pages/ReviewComposer.css';

const RATING_WORDS = ['', 'Disappointing', 'Not great', 'It was okay', 'Really good', 'Loved it'];
const FIT_OPTIONS = ['Runs small', 'A little small', 'True to size', 'A little large', 'Runs large'];
const QUICK_TAGS = ['Comfortable', 'Lovely fabric', 'Beautiful color', 'Well made', 'True to size', 'Gift-worthy'];
const STAR_PATH = 'm12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z';
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const IMAGE_SIZE_LIMIT = 2 * 1024 * 1024;
const MAX_REVIEW_LENGTH = 2000;

function formattedDisplayName(value, initialOnly) {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Your name';
  if (!initialOnly || parts.length < 2) return parts.join(' ');
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

function FieldLabel({ htmlFor, children, hint }) {
  return (
    <div className="review-composer-label-row">
      <label htmlFor={htmlFor}>{children}</label>
      {hint && <span>{hint}</span>}
    </div>
  );
}

function InlineError({ id, children }) {
  return (
    <AnimatePresence initial={false}>
      {children && (
        <motion.p
          id={id}
          className="review-composer-error"
          role="alert"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
        >
          {children}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

function RatingStars({ value, size = 17, className = '' }) {
  return (
    <span className={`review-composer-stars ${className}`} aria-label={`${value} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, index) => (
        <Star key={index} size={size} fill={index < value ? 'currentColor' : 'none'} aria-hidden="true" />
      ))}
    </span>
  );
}

function ProductImage({ product }) {
  return (
    <span className="review-composer-product-image">
      {product?.image
        ? <ResponsiveImage src={product.image} alt={product.name || ''} width="88" height="104" sizes="88px" />
        : <PackageCheck size={24} aria-hidden="true" />}
    </span>
  );
}

export default function ReviewComposer({
  mode,
  eligibleItems = [],
  initialItem,
  review,
  user,
  minLength = 40,
  maxPhotos = 4,
  tags: quickTags = QUICK_TAGS,
  onClose,
  onSave,
  onWriteAnother,
}) {
  const reduceMotion = Boolean(useReducedMotion());
  const id = useId();
  const minReviewLength = Math.max(1, Number(minLength) || 40);
  const photoLimit = Math.max(0, Math.floor(Number(maxPhotos) || 0));
  const [selectedItem, setSelectedItem] = useState(initialItem || eligibleItems[0] || null);
  const [rating, setRating] = useState(Number(review?.rating) || 0);
  const [hoverRating, setHoverRating] = useState(0);
  const [fit, setFit] = useState(Number(review?.fit) || 0);
  const [title, setTitle] = useState(review?.title || '');
  const [comment, setComment] = useState(review?.comment || '');
  const [selectedTags, setSelectedTags] = useState(review?.tags || []);
  const [recommend, setRecommend] = useState(review?.recommend ?? null);
  const [name, setName] = useState(review?.displayName || user?.name || '');
  const [initialOnly, setInitialOnly] = useState(review ? review.initialOnly !== false : true);
  const [images, setImages] = useState(review?.images || []);
  const [selectedPhotos, setSelectedPhotos] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [photoMessage, setPhotoMessage] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [tried, setTried] = useState(false);
  const [status, setStatus] = useState('idle');
  const fileInputRef = useRef(null);
  const ratingRefs = useRef([]);
  const fitRefs = useRef([]);
  const selectedPhotosRef = useRef(selectedPhotos);

  useEffect(() => {
    selectedPhotosRef.current = selectedPhotos;
  }, [selectedPhotos]);

  useEffect(() => () => {
    selectedPhotosRef.current.forEach(({ url }) => URL.revokeObjectURL(url));
  }, []);

  const firstName = name.trim().split(/\s+/).filter(Boolean)[0] || 'there';
  const visibleName = formattedDisplayName(name, initialOnly);
  const previewRating = hoverRating || rating;
  const reviewLength = comment.trim().length;
  const charactersLeft = Math.max(0, minReviewLength - reviewLength);
  const existingPhotoCount = images.length + selectedPhotos.length;
  const product = selectedItem || (review ? {
    productName: review.product?.name || review.productName || 'Nishree piece',
    image: review.product?.primaryImage || review.product?.image || '',
    variantName: review.variantName || '',
    productSlug: review.product?.slug,
    orderNumber: review.order?.orderNumber,
    deliveredAt: review.order?.deliveredAt,
  } : null);

  const errors = {
    rating: rating ? '' : 'Choose a star rating before submitting.',
    title: title.trim() ? '' : 'Add a short headline for your review.',
    comment: reviewLength >= minReviewLength
      ? ''
      : `Add at least ${minReviewLength} characters so other customers know what to expect.`,
    name: name.trim() ? '' : 'Add the name you want shown with your review.',
  };
  const showError = (field) => tried && Boolean(errors[field]);
  const fieldId = (field) => `${id}-${field}`;
  const displayedPhotoCount = Math.max(photoLimit, existingPhotoCount);

  const handleRatingKeyDown = (event, current) => {
    const next = {
      ArrowRight: Math.min(5, current + 1),
      ArrowUp: Math.min(5, current + 1),
      ArrowLeft: Math.max(1, current - 1),
      ArrowDown: Math.max(1, current - 1),
      Home: 1,
      End: 5,
    }[event.key];
    if (!next) return;
    event.preventDefault();
    setRating(next);
    ratingRefs.current[next - 1]?.focus();
  };

  const handleFitKeyDown = (event, current) => {
    const next = {
      ArrowRight: Math.min(5, current + 1),
      ArrowUp: Math.min(5, current + 1),
      ArrowLeft: Math.max(1, current - 1),
      ArrowDown: Math.max(1, current - 1),
      Home: 1,
      End: 5,
    }[event.key];
    if (!next) return;
    event.preventDefault();
    setFit(next);
    fitRefs.current[next - 1]?.focus();
  };

  const addPhotos = (fileList) => {
    if (!fileList?.length) return;
    const files = Array.from(fileList);
    const valid = files.filter((file) => IMAGE_TYPES.includes(file.type) && file.size <= IMAGE_SIZE_LIMIT);
    const invalidCount = files.length - valid.length;
    const available = Math.max(0, photoLimit - existingPhotoCount);
    const accepted = valid.slice(0, available);

    if (invalidCount) {
      setPhotoMessage('Use JPG, PNG or WebP images no larger than 2 MB each.');
    } else if (valid.length > available) {
      setPhotoMessage(`You can add ${available} more ${available === 1 ? 'photo' : 'photos'}.`);
    } else {
      setPhotoMessage('');
    }

    setSelectedPhotos((current) => [
      ...current,
      ...accepted.map((file) => ({ file, url: URL.createObjectURL(file) })),
    ]);
  };

  const removeSelectedPhoto = (url) => {
    URL.revokeObjectURL(url);
    setSelectedPhotos((current) => current.filter((photo) => photo.url !== url));
    setPhotoMessage('');
  };

  const submit = async (event) => {
    event.preventDefault();
    setTried(true);
    setSubmitError('');

    const firstInvalid = ['rating', 'title', 'comment', 'name'].find((field) => errors[field]);
    if (firstInvalid) {
      const target = firstInvalid === 'rating'
        ? ratingRefs.current[0]
        : document.getElementById(fieldId(firstInvalid));
      target?.focus();
      return;
    }

    if (mode === 'create' && !selectedItem) {
      setSubmitError('Choose a delivered piece before submitting your review.');
      return;
    }

    setStatus('sending');
    try {
      let reviewImages = images;
      if (selectedPhotos.length) {
        const uploaded = await customerApi.uploadReviewImages(selectedPhotos.map(({ file }) => file));
        reviewImages = [...images, ...uploaded];
        setImages(reviewImages);
        selectedPhotos.forEach(({ url }) => URL.revokeObjectURL(url));
        setSelectedPhotos([]);
      }

      const saved = await onSave({
        mode,
        selectedItem,
        review,
        values: {
          rating,
          fit,
          title: title.trim(),
          comment: comment.trim(),
          tags: selectedTags,
          recommend,
          displayName: visibleName === 'Your name' ? '' : visibleName,
          initialOnly,
          images: reviewImages,
        },
      });

      if (saved) setStatus('done');
      else setStatus('idle');
    } catch (requestError) {
      setSubmitError(normalizeApiError(requestError).message);
      setStatus('idle');
    }
  };

  const stars = previewRating || 0;
  const photoPreviews = [
    ...images.map((image) => ({ key: image.publicId || image.url, url: image.url, alt: 'Review photo' })),
    ...selectedPhotos.map((photo) => ({ key: photo.url, url: photo.url, alt: `Preview of ${photo.file.name}` })),
  ];

  return (
    <section className="page-wrap my-reviews-page review-composer-page" aria-labelledby={`${id}-title`}>
      <div className="breadcrumbs">
        <Link to="/account">My account</Link><span>/</span><button type="button" onClick={onClose}>My reviews</button><span>/</span><span>{mode === 'edit' ? 'Edit review' : 'Write a review'}</span>
      </div>
      <button className="review-composer-back" type="button" onClick={onClose}><ArrowLeft size={16} aria-hidden="true" /> Back to my reviews</button>
      <header className="review-composer-header">
        <div>
          <h1 id={`${id}-title`}>{mode === 'edit' ? 'Edit your review' : 'Write a review'}</h1>
          <p>Share the details that helped you love this piece. Your honest words help another customer choose with confidence.</p>
        </div>
        <span className="review-composer-verified"><BadgeCheck size={17} aria-hidden="true" /> Verified purchase</span>
      </header>

      <div className="review-composer-product">
        <ProductImage product={{ image: product?.image, name: product?.productName }} />
        <div className="review-composer-product-copy">
          {mode === 'create' && eligibleItems.length > 1 ? (
            <label htmlFor={`${id}-product`}>Reviewing
              <select
                id={`${id}-product`}
                value={selectedItem ? `${selectedItem.orderId}:${selectedItem.productId}` : ''}
                onChange={(event) => setSelectedItem(eligibleItems.find((item) => `${item.orderId}:${item.productId}` === event.target.value) || null)}
                disabled={status === 'sending'}
              >
                {eligibleItems.map((item) => (
                  <option key={`${item.orderId}:${item.productId}`} value={`${item.orderId}:${item.productId}`}>
                    {item.productName} · {item.orderNumber}
                  </option>
                ))}
              </select>
            </label>
          ) : <strong>{product?.productName || 'Your delivered piece'}</strong>}
          {product?.variantName && <span>{product.variantName}</span>}
          <span>{product?.deliveredAt ? `Delivered ${product.deliveredAt}` : product?.orderNumber ? `Order ${product.orderNumber}` : 'From your delivered order'}</span>
        </div>
        <PackageCheck className="review-composer-product-check" size={19} aria-hidden="true" />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {status === 'done' ? (
          <motion.section
            key="success"
            className="review-composer-success"
            role="status"
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <motion.svg className="review-composer-success-mark" viewBox="0 0 72 72" aria-hidden="true">
              <motion.circle cx="36" cy="36" r="32" fill="none" stroke="currentColor" strokeWidth="2.5" initial={reduceMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduceMotion ? 0 : 0.55 }} />
              <motion.path d="m22 37 9 9 19-21" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={reduceMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduceMotion ? 0 : 0.35, delay: reduceMotion ? 0 : 0.4 }} />
            </motion.svg>
            <h2>Thanks, {firstName}.</h2>
            <p>Your review is with our team for a quick check and will appear on the product page once approved.</p>
            <div className="review-composer-success-actions">
              {eligibleItems.length > 0 && <button type="button" className="button button-primary" onClick={onWriteAnother}>Write another review <ArrowRight size={15} /></button>}
              {product?.productSlug
                ? <Link className="button button-outline" to={`/products/${product.productSlug}`}>Back to product</Link>
                : <button type="button" className="button button-outline" onClick={onClose}>Back to my reviews</button>}
            </div>
          </motion.section>
        ) : (
          <motion.div
            key="composer"
            className="review-composer-layout"
            initial={reduceMotion ? false : { opacity: 0, y: 9 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <form className="review-composer-form" noValidate onSubmit={(event) => void submit(event)}>
              <fieldset className="review-composer-section review-rating-section">
                <legend id={`${id}-rating-label`}>Overall rating</legend>
                <div className="review-rating-controls">
                  <div
                    className="review-rating-options"
                    role="radiogroup"
                    aria-labelledby={`${id}-rating-label`}
                    aria-invalid={showError('rating') || undefined}
                    aria-describedby={showError('rating') ? fieldId('rating-error') : undefined}
                    onMouseLeave={() => setHoverRating(0)}
                  >
                    {[1, 2, 3, 4, 5].map((value) => (
                      <motion.button
                        key={value}
                        ref={(element) => { ratingRefs.current[value - 1] = element; }}
                        type="button"
                        role="radio"
                        aria-checked={rating === value}
                        aria-label={`${value} star${value === 1 ? '' : 's'} — ${RATING_WORDS[value]}`}
                        tabIndex={(rating || 1) === value ? 0 : -1}
                        onMouseEnter={() => setHoverRating(value)}
                        onClick={() => setRating(value)}
                        onKeyDown={(event) => handleRatingKeyDown(event, value)}
                        disabled={status === 'sending'}
                        whileTap={reduceMotion ? undefined : { scale: 0.88 }}
                      >
                        <motion.svg
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                          animate={reduceMotion ? undefined : { scale: rating === value ? [1, 1.2, 1] : 1 }}
                          transition={{ duration: 0.32 }}
                        >
                          <path d={STAR_PATH} fill={value <= stars ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.25" />
                        </motion.svg>
                      </motion.button>
                    ))}
                  </div>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={previewRating || 'empty'}
                      className={`review-rating-word${previewRating ? ' is-selected' : ''}`}
                      aria-hidden="true"
                      initial={reduceMotion ? false : { opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5 }}
                    >
                      {previewRating ? RATING_WORDS[previewRating] : 'Tap to rate'}
                    </motion.span>
                  </AnimatePresence>
                </div>
                <InlineError id={fieldId('rating-error')}>{showError('rating') ? errors.rating : ''}</InlineError>
              </fieldset>

              <fieldset className="review-composer-section review-fit-section">
                <legend id={`${id}-fit-label`}>How does it fit? <span>Optional</span></legend>
                <LayoutGroup id={`${id}-fit`}>
                  <div className="review-fit-options" role="radiogroup" aria-labelledby={`${id}-fit-label`}>
                    {FIT_OPTIONS.map((label, index) => {
                      const value = index + 1;
                      const selected = fit === value;
                      return (
                        <button
                          key={label}
                          ref={(element) => { fitRefs.current[index] = element; }}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          aria-label={label}
                          tabIndex={(fit || 1) === value ? 0 : -1}
                          onClick={() => setFit(selected ? 0 : value)}
                          onKeyDown={(event) => handleFitKeyDown(event, value)}
                          disabled={status === 'sending'}
                        >
                          {selected && <motion.span className="review-fit-pill" layoutId={`${id}-fit-pill`} transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }} />}
                          <span className={`review-fit-dot${selected ? ' is-selected' : ''}`} />
                        </button>
                      );
                    })}
                  </div>
                </LayoutGroup>
                <div className="review-fit-labels"><span>Runs small</span><span>True to size</span><span>Runs large</span></div>
              </fieldset>

              <div className="review-composer-section">
                <FieldLabel htmlFor={fieldId('title')} hint={`${title.length}/60`}>Headline</FieldLabel>
                <input
                  id={fieldId('title')}
                  className="review-composer-input"
                  value={title}
                  maxLength={60}
                  placeholder="Sum it up in a few words"
                  onChange={(event) => { setTitle(event.target.value); setSubmitError(''); }}
                  aria-invalid={showError('title') || undefined}
                  aria-describedby={showError('title') ? fieldId('title-error') : undefined}
                  disabled={status === 'sending'}
                />
                <InlineError id={fieldId('title-error')}>{showError('title') ? errors.title : ''}</InlineError>
              </div>

              <div className="review-composer-section">
                <FieldLabel htmlFor={fieldId('comment')} hint={<span aria-live="polite">{charactersLeft ? `${charactersLeft} more characters` : 'Minimum reached'}</span>}>Your review</FieldLabel>
                <textarea
                  id={fieldId('comment')}
                  className="review-composer-input review-composer-textarea"
                  rows={5}
                  maxLength={MAX_REVIEW_LENGTH}
                  placeholder="What stood out when you wore it? How did the fabric, fit or finish feel?"
                  value={comment}
                  onChange={(event) => { setComment(event.target.value); setSubmitError(''); }}
                  aria-invalid={showError('comment') || undefined}
                  aria-describedby={showError('comment') ? fieldId('comment-error') : undefined}
                  disabled={status === 'sending'}
                />
                <div className="review-composer-progress" aria-hidden="true">
                  <motion.span
                    animate={{ width: `${Math.min(100, (reviewLength / minReviewLength) * 100)}%` }}
                    transition={{ duration: reduceMotion ? 0 : 0.22 }}
                    className={charactersLeft ? '' : 'is-complete'}
                  />
                </div>
                <InlineError id={fieldId('comment-error')}>{showError('comment') ? errors.comment : ''}</InlineError>
              </div>

              <fieldset className="review-composer-section review-tag-section">
                <legend id={`${id}-tags-label`}>Quick tags <span>{selectedTags.length}/3</span></legend>
                <div className="review-tag-options" role="group" aria-labelledby={`${id}-tags-label`}>
                  {quickTags.slice(0, 6).map((tag) => {
                    const selected = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        className={selected ? 'is-selected' : ''}
                        aria-pressed={selected}
                        disabled={status === 'sending' || (!selected && selectedTags.length >= 3)}
                        onClick={() => setSelectedTags((current) => selected ? current.filter((item) => item !== tag) : [...current, tag])}
                      >
                        {selected && <Check size={13} aria-hidden="true" />}{tag}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="review-composer-section review-photo-section">
                <div className="review-photo-heading">
                  <div><h2>Add photos</h2><p>Show the details you loved. JPG, PNG or WebP · 2 MB max each.</p></div>
                  <span>{existingPhotoCount}/{displayedPhotoCount}</span>
                </div>
                <input
                  ref={fileInputRef}
                  className="review-composer-file-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(event) => { addPhotos(event.target.files); event.target.value = ''; }}
                  disabled={existingPhotoCount >= photoLimit || status === 'sending'}
                />
                <button
                  type="button"
                  className={`review-photo-dropzone${dragging ? ' is-dragging' : ''}`}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => { event.preventDefault(); setDragging(false); addPhotos(event.dataTransfer.files); }}
                  disabled={existingPhotoCount >= photoLimit || status === 'sending'}
                  aria-label="Choose or drop review photos"
                >
                  <ImagePlus size={19} aria-hidden="true" />
                  <span><strong>Choose photos</strong> or drag them here</span>
                </button>
                {photoMessage && <p className="review-photo-message" role="status">{photoMessage}</p>}
                <AnimatePresence initial={false}>
                  {photoPreviews.length > 0 && (
                    <motion.div className="review-photo-grid" layout>
                      {photoPreviews.map((photo) => {
                        const selected = selectedPhotos.find((item) => item.url === photo.url);
                        return (
                          <motion.figure key={photo.key} layout initial={reduceMotion ? false : { opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.92 }}>
                            <img src={photo.url} alt={photo.alt} />
                            <button
                              type="button"
                              aria-label={`Remove ${selected?.file.name || 'review photo'}`}
                              disabled={status === 'sending'}
                              onClick={() => selected ? removeSelectedPhoto(selected.url) : setImages((current) => current.filter((image) => (image.publicId || image.url) !== photo.key))}
                            ><X size={14} /></button>
                          </motion.figure>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <fieldset className="review-composer-section review-recommend-section">
                <legend>Would you recommend it?</legend>
                <div className="review-recommend-options">
                  {[true, false].map((value) => (
                    <button key={String(value)} type="button" className={recommend === value ? 'is-selected' : ''} aria-pressed={recommend === value} onClick={() => setRecommend(value)} disabled={status === 'sending'}>
                      {value ? <ThumbsUp size={16} aria-hidden="true" /> : <ThumbsDown size={16} aria-hidden="true" />}{value ? 'Yes, I would' : 'Not this time'}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="review-composer-section">
                <FieldLabel htmlFor={fieldId('name')}>Name shown on your review</FieldLabel>
                <input
                  id={fieldId('name')}
                  className="review-composer-input"
                  value={name}
                  maxLength={80}
                  onChange={(event) => { setName(event.target.value); setSubmitError(''); }}
                  aria-invalid={showError('name') || undefined}
                  aria-describedby={showError('name') ? fieldId('name-error') : undefined}
                  disabled={status === 'sending'}
                />
                <InlineError id={fieldId('name-error')}>{showError('name') ? errors.name : ''}</InlineError>
                <label className="review-name-privacy">
                  <input type="checkbox" checked={initialOnly} onChange={(event) => setInitialOnly(event.target.checked)} disabled={status === 'sending'} />
                  Show only my first name and last initial
                </label>
                <div className="review-account-email">
                  <span>Email</span>
                  <input value={user?.email || ''} readOnly aria-label="Email address, private and not shown publicly" placeholder="Account email unavailable" />
                  <small>Your email is private and will not appear with your review.</small>
                </div>
              </div>

              <p className="review-composer-moderation"><Sparkles size={15} aria-hidden="true" /> Reviews are checked by our team before they appear publicly.</p>
              <AnimatePresence initial={false}>
                {submitError && <motion.p className="review-composer-submit-error" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>{submitError}</motion.p>}
              </AnimatePresence>
              <button className="button button-primary review-composer-submit" type="submit" disabled={status === 'sending' || (mode === 'create' && !selectedItem)}>
                {status === 'sending' ? <><motion.span className="review-composer-spinner" animate={reduceMotion ? undefined : { rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }} /> Submitting your review…</> : <>Submit review for approval <ArrowRight size={15} aria-hidden="true" /></>}
              </button>
            </form>

            <aside className="review-live-preview" aria-label="Live review preview">
              <div className="review-preview-heading"><span>Live preview</span><span>As it will appear</span></div>
              <article className="review-preview-card">
                <div className="review-preview-author">
                  <span className="review-preview-avatar" aria-hidden="true">{visibleName === 'Your name' ? 'Y' : visibleName[0].toUpperCase()}</span>
                  <div><strong>{visibleName}</strong><span>Just now · Verified purchase</span></div>
                  <BadgeCheck size={16} aria-label="Verified purchase" />
                </div>
                <RatingStars value={previewRating} className={previewRating ? 'is-active' : ''} />
                <h2>{title || 'Your headline will appear here'}</h2>
                <p>{comment || 'Your review will take shape here as you write.'}</p>
                {selectedTags.length > 0 && <div className="review-preview-tags">{selectedTags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
                {fit > 0 && <div className="review-preview-detail"><span>Fit</span><strong>{FIT_OPTIONS[fit - 1]}</strong></div>}
                {recommend !== null && <div className="review-preview-detail"><span>Would recommend</span><strong>{recommend ? 'Yes' : 'No'}</strong></div>}
                {photoPreviews.length > 0 && <div className="review-preview-photos">{photoPreviews.slice(0, photoLimit).map((photo) => <img key={photo.key} src={photo.url} alt="" />)}</div>}
              </article>
              <p className="review-preview-private"><BadgeCheck size={14} aria-hidden="true" /> Your email is never shown publicly.</p>
            </aside>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
