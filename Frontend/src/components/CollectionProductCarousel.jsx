import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { Link } from 'react-router-dom';
import { formatPrice, productImage } from '../utils/format';

const AUTOPLAY_SECONDS = 5;

function getProductDetails(product) {
  const details = [
    product.material,
    product.color,
    product.sareeLength,
    product.occasion?.[0],
  ].filter(Boolean).map(String);
  return [...new Set(details)].slice(0, 3);
}

function ProgressBar({ index, activeIndex, progress }) {
  const width = useTransform(progress, (value) => {
    const fill = index === activeIndex ? value : index < activeIndex ? 1 : 0;
    return `${fill * 100}%`;
  });

  return (
    <span className="collection-product-carousel__progress">
      <motion.span style={{ width }} />
    </span>
  );
}

export default function CollectionProductCarousel({
  collection,
  products,
  interval = AUTOPLAY_SECONDS,
  autoplay = true,
}) {
  const slides = useMemo(() => products
    .slice(0, 4)
    .map((product) => ({
      ...product,
      image: productImage(product),
    }))
    .filter((product) => product.image), [products]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [manuallyPaused, setManuallyPaused] = useState(false);
  const [pointerInside, setPointerInside] = useState(false);
  const [focusInside, setFocusInside] = useState(false);
  const touchStartX = useRef(0);
  const pointerStartX = useRef(null);
  const progress = useMotionValue(0);
  const reduceMotion = Boolean(useReducedMotion());
  const isPaused = manuallyPaused || pointerInside || focusInside;
  const duration = Number.isFinite(Number(interval)) && Number(interval) > 0
    ? Number(interval)
    : AUTOPLAY_SECONDS;

  useEffect(() => {
    if (!autoplay || slides.length < 2 || isPaused || reduceMotion) {
      return undefined;
    }

    const animation = animate(progress, 1, {
      duration: duration * (1 - progress.get()),
      ease: 'linear',
      onComplete: () => {
        progress.set(0);
        setDirection(1);
        setActiveIndex((index) => (index + 1) % slides.length);
      },
    });

    return () => animation.stop();
  }, [activeIndex, autoplay, duration, isPaused, progress, reduceMotion, slides.length]);

  if (!slides.length) return null;

  const slide = slides[activeIndex] || slides[0];
  const details = getProductDetails(slide);
  const description = slide.shortDescription || slide.description || collection.description;
  const price = slide.salePrice ?? slide.basePrice;
  const hasCompareAtPrice = slide.salePrice != null && slide.salePrice < slide.basePrice;

  const goTo = (index, travelDirection) => {
    const nextIndex = (index + slides.length) % slides.length;
    if (nextIndex === activeIndex) return;
    progress.set(0);
    setDirection(travelDirection ?? (nextIndex > activeIndex ? 1 : -1));
    setActiveIndex(nextIndex);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goTo(activeIndex + 1, 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goTo(activeIndex - 1, -1);
    }
  };

  const eyebrow = [slide.material, slide.color].filter(Boolean).join(' · ') || collection.name;

  return (
    <section
      className="collection-product-carousel"
      aria-label={`${collection.name} featured sarees`}
      aria-roledescription="carousel"
    >
      <div
        className="collection-product-carousel__panel"
        onKeyDown={handleKeyDown}
        onMouseEnter={() => setPointerInside(true)}
        onMouseLeave={() => setPointerInside(false)}
        onFocus={() => setFocusInside(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocusInside(false);
        }}
        onTouchStart={(event) => {
          touchStartX.current = event.changedTouches[0]?.clientX || 0;
        }}
        onTouchEnd={(event) => {
          const touchEndX = event.changedTouches[0]?.clientX || 0;
          const distance = touchEndX - touchStartX.current;
          if (Math.abs(distance) > 60) goTo(activeIndex + (distance < 0 ? 1 : -1), distance < 0 ? 1 : -1);
          touchStartX.current = 0;
        }}
      >
        <AnimatePresence initial={false} mode="wait" custom={direction}>
          <motion.div
            className="collection-product-carousel__copy"
            key={`copy-${slide._id || slide.slug}`}
            initial={reduceMotion ? false : { opacity: 0, x: direction * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, x: direction * -24 }}
            transition={{ duration: reduceMotion ? 0 : 0.38, ease: [0.22, 1, 0.36, 1] }}
          >
            <motion.p
              className="collection-product-carousel__collection"
              initial={reduceMotion ? false : { opacity: 0, x: direction * 18 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.38, delay: reduceMotion ? 0 : 0.04 }}
            >
              {eyebrow}
            </motion.p>
            <motion.h2
              className="collection-product-carousel__title"
              initial={reduceMotion ? false : { opacity: 0, x: direction * 28 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.42, delay: reduceMotion ? 0 : 0.08 }}
            >
              {slide.name}
            </motion.h2>
            {description && (
              <motion.p
                className="collection-product-carousel__description"
                initial={reduceMotion ? false : { opacity: 0, x: direction * 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.4, delay: reduceMotion ? 0 : 0.14 }}
              >
                {description}
              </motion.p>
            )}
            {details.length > 0 && (
              <motion.ul
                className="collection-product-carousel__details"
                aria-label="Saree details"
                initial={reduceMotion ? false : { opacity: 0, y: 7 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.35, delay: reduceMotion ? 0 : 0.19 }}
              >
                {details.map((detail) => <li key={detail}>{detail}</li>)}
              </motion.ul>
            )}
            <motion.div
              className="collection-product-carousel__purchase"
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.38, delay: reduceMotion ? 0 : 0.23 }}
            >
              <Link className="collection-product-carousel__shop" to={`/products/${slide.slug}`}>
                Discover this saree <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <span className="collection-product-carousel__price">
                {formatPrice(price, slide.currency)}
                {hasCompareAtPrice && <del>{formatPrice(slide.basePrice, slide.currency)}</del>}
              </span>
            </motion.div>
          </motion.div>
        </AnimatePresence>

        <AnimatePresence initial={false} mode="wait" custom={direction}>
          <motion.div
            className="collection-product-carousel__image-wrap"
            key={`image-${slide._id || slide.slug}`}
            initial={reduceMotion ? false : { opacity: 0, x: direction * 46, scale: 1.035 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, x: direction * -34, scale: 0.99 }}
            transition={{ duration: reduceMotion ? 0 : 0.68, ease: [0.22, 1, 0.36, 1] }}
            onPointerDown={(event) => {
              if (event.pointerType === 'mouse' && event.button === 0) pointerStartX.current = event.clientX;
            }}
            onPointerUp={(event) => {
              if (pointerStartX.current == null) return;
              const distance = event.clientX - pointerStartX.current;
              if (Math.abs(distance) > 70) goTo(activeIndex + (distance < 0 ? 1 : -1), distance < 0 ? 1 : -1);
              pointerStartX.current = null;
            }}
            onPointerCancel={() => { pointerStartX.current = null; }}
          >
            <img
              src={slide.image}
              alt={slide.imageAltText || slide.name}
              fetchPriority="high"
              decoding="async"
              draggable="false"
              onError={(event) => {
                if (collection.bannerImage && !event.currentTarget.dataset.fallbackApplied) {
                  event.currentTarget.dataset.fallbackApplied = 'true';
                  event.currentTarget.src = collection.bannerImage;
                  event.currentTarget.alt = collection.name;
                } else {
                  event.currentTarget.hidden = true;
                }
              }}
            />
            <span className="collection-product-carousel__ordinal" aria-hidden="true">
              {String(activeIndex + 1).padStart(2, '0')}
            </span>
          </motion.div>
        </AnimatePresence>

        {slides.length > 1 && (
          <div className="collection-product-carousel__controls">
            <div className="collection-product-carousel__indicators" role="group" aria-label="Choose a featured saree">
              {slides.map((item, index) => (
                <button
                  className={`collection-product-carousel__indicator${index === activeIndex ? ' is-active' : ''}`}
                  key={item._id || item.slug}
                  type="button"
                  aria-label={`Show ${item.name}`}
                  aria-pressed={index === activeIndex}
                  onClick={() => goTo(index, index > activeIndex ? 1 : -1)}
                >
                  <ProgressBar index={index} activeIndex={activeIndex} progress={progress} />
                  <span className="collection-product-carousel__indicator-name">{item.name}</span>
                </button>
              ))}
            </div>
            <div className="collection-product-carousel__arrows">
              <button
                type="button"
                aria-label={manuallyPaused ? 'Resume featured sarees' : 'Pause featured sarees'}
                aria-pressed={manuallyPaused}
                onClick={() => setManuallyPaused((paused) => !paused)}
              >
                {manuallyPaused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
              </button>
              <button type="button" aria-label="Previous saree" onClick={() => goTo(activeIndex - 1, -1)}>
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
              <button type="button" aria-label="Next saree" onClick={() => goTo(activeIndex + 1, 1)}>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
        <p className="sr-only" aria-live={isPaused ? 'polite' : 'off'}>
          {slide.name}, {formatPrice(price, slide.currency)}
        </p>
      </div>
    </section>
  );
}
