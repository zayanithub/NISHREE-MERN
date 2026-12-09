import { useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import ResponsiveImage from './ResponsiveImage';
import './CategoryCard.css';

gsap.registerPlugin(useGSAP);

const variantClasses = {
  editorial: {
    link: 'category-card-link category-card-link--editorial',
    image: 'category-card-image category-card-image--editorial',
    copy: 'category-copy',
    arrow: 'category-arrow',
  },
  shop: {
    link: 'shop-category-card',
    image: 'shop-category-card-image',
    copy: 'shop-category-card-copy',
    arrow: 'shop-category-card-arrow',
  },
  collection: {
    link: 'collection-category-card',
    image: 'collection-category-image',
    copy: 'collection-category-copy',
    arrow: 'collection-category-arrow',
  },
};

export default function CategoryCard({
  category,
  to,
  image,
  fallbackImage,
  variant = 'shop',
  sizes = '(max-width: 600px) 48vw, (max-width: 1000px) 32vw, 24vw',
  className = '',
}) {
  const [isActive, setIsActive] = useState(false);
  const cardRef = useRef(null);
  const arrowRef = useRef(null);
  const reduceMotion = useReducedMotion();
  const classes = variantClasses[variant] || variantClasses.shop;
  const description = category.description || '';

  useGSAP(() => {
    if (reduceMotion || !arrowRef.current) return undefined;

    gsap.to(arrowRef.current, {
      x: isActive ? 3 : 0,
      y: isActive ? -3 : 0,
      rotation: isActive ? 7 : 0,
      duration: 0.26,
      ease: 'power2.out',
      overwrite: 'auto',
    });
    return undefined;
  }, { scope: cardRef, dependencies: [isActive, reduceMotion], revertOnUpdate: true });

  const handleImageError = (event) => {
    if (!fallbackImage || event.currentTarget.dataset.categoryFallbackApplied) return;
    event.currentTarget.dataset.categoryFallbackApplied = 'true';
    event.currentTarget.src = fallbackImage;
  };

  const handleBlur = (event) => {
    const nextTarget = event.relatedTarget;
    if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
      setIsActive(false);
    }
  };

  return (
    <motion.div
      ref={cardRef}
      className={`category-card-motion category-card-motion--${variant} min-w-0${className ? ` ${className}` : ''}`}
      whileHover={reduceMotion ? undefined : { y: -4 }}
      whileTap={reduceMotion ? undefined : { scale: 0.99 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      onHoverStart={() => setIsActive(true)}
      onHoverEnd={() => setIsActive(false)}
      onFocusCapture={() => setIsActive(true)}
      onBlurCapture={handleBlur}
    >
      <Link
        className={`category-card-link ${classes.link}`}
        to={to}
        aria-label={`Explore ${category.name}`}
      >
        <span className={`category-card-media ${classes.image}`}>
          <ResponsiveImage
            src={image || fallbackImage}
            alt=""
            sizes={sizes}
            loading="lazy"
            decoding="async"
            width="720"
            height="880"
            onError={handleImageError}
          />
          {variant === 'shop' && <span className="shop-category-card-kicker">The Nishree edit</span>}
          {variant === 'collection' && (
            <span className={classes.arrow} aria-hidden="true">
              <ArrowUpRight ref={arrowRef} size={17} />
            </span>
          )}
        </span>

        {variant === 'editorial' && (
          <>
            <span className="category-scrim" aria-hidden="true" />
            <span className={classes.copy}>
              <small>THE NISHREE COLLECTION</small>
              <strong>{category.name}</strong>
              <span>{description || 'A considered edit from Nishree Attire.'}</span>
            </span>
            <span className={classes.arrow} aria-hidden="true">
              <ArrowUpRight ref={arrowRef} size={18} />
            </span>
          </>
        )}

        {variant === 'shop' && (
          <>
            <span className={classes.copy}>
              <strong>{category.name}</strong>
              <small>{description || 'Explore this Nishree collection'}</small>
            </span>
            <span className={classes.arrow} aria-hidden="true">
              <ArrowUpRight ref={arrowRef} size={17} />
            </span>
          </>
        )}

        {variant === 'collection' && (
          <span className={classes.copy}>
            <strong className="collection-category-name">{category.name}</strong>
            {description && <span className="collection-category-description">{description}</span>}
          </span>
        )}
      </Link>
    </motion.div>
  );
}
