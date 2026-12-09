import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Image as ImageIcon, ShieldCheck, ThumbsUp } from 'lucide-react';
import { formatDate } from '../utils/format';
import './ProductReviewsBlock.css';

const SORTS = {
  helpful: 'Most helpful',
  newest: 'Newest',
  high: 'Highest rated',
  low: 'Lowest rated',
};

const FIT_LABELS = ['', 'Runs small', 'A little small', 'True to size', 'A little large', 'Runs large'];

function Stars({ value = 0, size = 14 }) {
  return (
    <span className="prb-stars" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <svg key={star} width={size} height={size} viewBox="0 0 24 24" fill={star <= value ? 'currentColor' : 'none'} aria-hidden="true">
          <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.5 2.9 1-6.1L3.2 9.5l6.1-.9z" />
        </svg>
      ))}
    </span>
  );
}

function authorInitials(author) {
  return author.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('');
}

function helpfulCount(review, voted) {
  return Number(review.helpfulCount ?? review.helpful ?? 0) + (voted ? 1 : 0);
}

function reviewId(review) {
  return review._id || review.id;
}

function reviewTopics(review) {
  return review.tags || review.topics || [];
}

function reviewHasPhoto(review) {
  return Boolean(review.photo || review.images?.length);
}

export default function ProductReviewsBlock({
  product,
  reviews = [],
  summary,
  pageSize = 4,
  onHelpful,
  hasMore = false,
  loadingMore = false,
  loadMoreError = '',
  onLoadMore,
  theme = 'light',
  className = '',
}) {
  const reduceMotion = Boolean(useReducedMotion());
  const [topic, setTopic] = useState('');
  const [rating, setRating] = useState(null);
  const [withPhotos, setWithPhotos] = useState(false);
  const [sort, setSort] = useState('helpful');
  const [shown, setShown] = useState(pageSize);
  const [expanded, setExpanded] = useState({});
  const [voted, setVoted] = useState({});
  const totalReviews = summary?.reviewCount ?? reviews.length;
  const average = summary?.averageRating ?? (
    reviews.length ? reviews.reduce((total, review) => total + review.rating, 0) / reviews.length : 0
  );
  const filterActive = Boolean(topic || rating || withPhotos);

  const topics = useMemo(() => {
    const counts = new Map();
    reviews.forEach((review) => {
      [...new Set(reviewTopics(review))].forEach((tag) => counts.set(tag, (counts.get(tag) || 0) + 1));
    });
    return [...counts.entries()]
      .sort(([nameA, countA], [nameB, countB]) => countB - countA || nameA.localeCompare(nameB))
      .slice(0, 6);
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    const matches = reviews.filter((review) => (
      (!topic || reviewTopics(review).includes(topic))
      && (!rating || review.rating === rating)
      && (!withPhotos || reviewHasPhoto(review))
    ));

    return matches.sort((a, b) => {
      const recentFirst = (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
      if (sort === 'newest') return recentFirst;
      if (sort === 'high') return b.rating - a.rating || recentFirst;
      if (sort === 'low') return a.rating - b.rating || recentFirst;
      return helpfulCount(b, voted[reviewId(b)]) - helpfulCount(a, voted[reviewId(a)]) || recentFirst;
    });
  }, [rating, reviews, sort, topic, voted, withPhotos]);

  const visibleReviews = filteredReviews.slice(0, shown);
  const resetPage = () => setShown(pageSize);
  const clearFilters = () => {
    setTopic('');
    setRating(null);
    setWithPhotos(false);
    resetPage();
  };
  const showMore = () => {
    const nextShown = shown + pageSize;
    setShown(nextShown);
    if (hasMore && onLoadMore && nextShown >= filteredReviews.length) onLoadMore();
  };
  const handleHelpful = (review) => {
    const nextVoted = !voted[review._id];
    setVoted((current) => ({ ...current, [review._id]: nextVoted }));
    if (nextVoted) onHelpful?.(review._id);
  };

  return (
    <section className={`product-reviews-block product-reviews-block--${theme} ${className}`} aria-labelledby="product-reviews-title">
      <header className="prb-header">
        <div className="prb-heading-copy">
          <h2 id="product-reviews-title">Reviews</h2>
          <div className="prb-summary">
            <strong>{Number(average).toFixed(1)}</strong>
            <Stars value={Math.round(average)} size={15} />
            <span>{totalReviews} {totalReviews === 1 ? 'review' : 'reviews'} of {product}</span>
          </div>
        </div>
        <label className="prb-sort">
          <span className="prb-visually-hidden">Sort reviews</span>
          <select value={sort} onChange={(event) => { setSort(event.target.value); resetPage(); }}>
            {Object.entries(SORTS).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select>
        </label>
      </header>

      <div className="prb-filters" role="group" aria-label="Filter reviews">
        <button type="button" className={`prb-chip${withPhotos ? ' is-active' : ''}`} aria-pressed={withPhotos} onClick={() => { setWithPhotos((current) => !current); resetPage(); }}>
          <ImageIcon size={14} aria-hidden="true" /> With photos
        </button>
        {[5, 4, 3].map((value) => (
          <button type="button" className={`prb-chip${rating === value ? ' is-active' : ''}`} aria-pressed={rating === value} onClick={() => { setRating((current) => current === value ? null : value); resetPage(); }} key={value}>
            {value} <span aria-hidden="true">★</span>
          </button>
        ))}
        {topics.length > 0 && <span className="prb-filter-divider" aria-hidden="true" />}
        {topics.map(([name, count]) => (
          <button type="button" className={`prb-chip prb-topic-chip${topic === name ? ' is-active' : ''}`} aria-pressed={topic === name} onClick={() => { setTopic((current) => current === name ? '' : name); resetPage(); }} key={name}>
            {name} <span className="prb-topic-count">{count}</span>
          </button>
        ))}
      </div>

      <p className="prb-count" aria-live="polite">
        {filterActive
          ? `${filteredReviews.length} ${filteredReviews.length === 1 ? 'review matches' : 'reviews match'}`
          : `Showing ${Math.min(shown, filteredReviews.length)} of ${totalReviews}`}
      </p>

      {filteredReviews.length > 0 ? (
        <ul className="prb-list">
          <AnimatePresence initial={false} mode="popLayout">
            {visibleReviews.map((review, index) => {
              const id = reviewId(review);
              const author = review.displayName || review.author || review.user?.name || 'Nishree customer';
              const body = review.comment || review.body || 'A customer shared a rating for this piece.';
              const isLong = body.length > 170;
              const isExpanded = Boolean(expanded[id]);
              const isVoted = Boolean(voted[id]);
              const helpful = helpfulCount(review, isVoted);
              const photo = review.photo || review.images?.[0]?.url;
              const reply = typeof review.reply === 'string' ? review.reply : review.reply?.comment || review.reply?.text;
              const replyAuthor = review.reply && typeof review.reply === 'object' ? review.reply.author : '';
              const topicsForReview = reviewTopics(review);
              const date = review.date || (review.createdAt ? formatDate(review.createdAt) : '');
              const variant = review.variantName || review.variant;
              const verified = review.isVerifiedPurchase ?? review.verified;
              const details = [
                review.fit > 0 ? `Fit · ${FIT_LABELS[review.fit]}` : '',
                review.recommend != null ? (review.recommend ? 'Would recommend' : 'Would not recommend') : '',
              ].filter(Boolean);

              return (
                <motion.li
                  className="prb-review-row"
                  key={id}
                  initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1], delay: reduceMotion ? 0 : Math.min(index, 4) * 0.035 }}
                >
                  <div className="prb-author">
                    <span className="prb-avatar" aria-hidden="true">{authorInitials(author)}</span>
                    <span className="prb-author-copy">
                      <strong>{author}</strong>
                      {review.location && <span className="prb-location">{review.location}</span>}
                      {verified && (
                        <span className="prb-verified"><ShieldCheck size={14} aria-hidden="true" /> Verified buyer</span>
                      )}
                    </span>
                  </div>

                  <div className="prb-review-content">
                    <div className="prb-review-meta">
                      <Stars value={review.rating} />
                      <span>{date}{variant ? ` · ${variant}` : ''}</span>
                    </div>
                    {review.title && <h3>{review.title}</h3>}
                    <p className="prb-body">
                      {isLong && !isExpanded ? `${body.slice(0, 170).trimEnd()}…` : body}
                      {isLong && (
                        <button
                          type="button"
                          className="prb-read-more"
                          aria-expanded={isExpanded}
                          onClick={() => setExpanded((current) => ({ ...current, [id]: !isExpanded }))}
                        >
                          {isExpanded ? 'Show less' : 'Read more'}
                        </button>
                      )}
                    </p>

                    {photo && (
                      <img className="prb-photo" src={photo} alt={`Photo shared by ${author}`} loading="lazy" />
                    )}

                    {(topicsForReview.length > 0 || details.length > 0) && (
                      <div className="prb-review-tags">
                        {topicsForReview.map((tag) => <span key={tag}>{tag}</span>)}
                        {details.map((detail) => <span key={detail}>{detail}</span>)}
                      </div>
                    )}

                    {reply && (
                      <div className="prb-reply">
                        <strong>Reply from {replyAuthor || 'Nishree'}</strong>
                        <p>{reply}</p>
                      </div>
                    )}

                    <div className="prb-helpful">
                      <span>Helpful?</span>
                      <button
                        type="button"
                        aria-pressed={isVoted}
                        aria-label={`Mark review by ${author} as helpful, ${helpful} people found it helpful`}
                        onClick={() => handleHelpful({ ...review, _id: id })}
                      >
                        <motion.span
                          key={String(isVoted)}
                          initial={reduceMotion || !isVoted ? false : { scale: 0.55, rotate: -16 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={{ type: 'spring', stiffness: 440, damping: 16 }}
                          aria-hidden="true"
                        >
                          <ThumbsUp size={14} fill={isVoted ? 'currentColor' : 'none'} />
                        </motion.span>
                        <span>{helpful}</span>
                      </button>
                    </div>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      ) : (
        <div className="prb-empty">
          <p>{filterActive ? 'No reviews match these filters.' : 'There are no published reviews for this piece yet.'}</p>
          {filterActive && <button type="button" onClick={clearFilters}>Clear filters</button>}
        </div>
      )}

      {loadMoreError && <p className="prb-load-error" role="alert">{loadMoreError}</p>}
      {(shown < filteredReviews.length || hasMore) && (
        <div className="prb-more">
          <button type="button" onClick={showMore} disabled={loadingMore}>
            {loadingMore
              ? 'Loading more reviews…'
              : shown < filteredReviews.length
                ? `Show ${Math.min(pageSize, filteredReviews.length - shown)} more reviews`
                : loadMoreError ? 'Try again' : 'Load more reviews'}
          </button>
        </div>
      )}
    </section>
  );
}
