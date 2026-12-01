import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

import { homepageApi } from '../api/homepageApi';
import ResponsiveImage from '../components/ResponsiveImage';
import SpecularButton from '../components/SpecularButton';
import './HomePage.css';

const HomeDiscoverySections = lazy(
  () => import('../components/home/HomeDiscoverySections')
);

const FALLBACK_HERO_SLIDES = [
  {
    url: '/homepage-images/hero-peach-selfie.webp',
    title: 'Elegant peach saree selfie shoot',
    altText: 'A model in a dark saree in a warm peach boutique setting',
  },
  {
    url: '/homepage-images/hero-boutique-display.webp',
    title: 'Elegant saree boutique display',
    altText: 'A rose saree displayed in a softly lit boutique',
  },
  {
    url: '/homepage-images/hero-traditional-portrait.webp',
    title: 'Elegant saree portrait',
    altText: 'A model in a richly patterned saree in a traditional setting',
  },
  {
    url: '/homepage-images/hero-maroon-temple.webp',
    title: 'Serene maroon saree in temple glow',
    altText: 'A model in a maroon saree among warmly lit temple architecture',
  },
];

export default function HomePage() {
  const [heroSlides, setHeroSlides] = useState(FALLBACK_HERO_SLIDES);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    const controller = new AbortController();
    homepageApi.images(controller.signal)
      .then((images) => {
        if (controller.signal.aborted) return;
        const managedSlides = images
          .filter((image) => image.section === 'hero')
          .map(({ url, title, altText }) => ({ url, title, altText }));
        if (managedSlides.length) setHeroSlides(managedSlides);
      })
      .catch((error) => {
        if (!controller.signal.aborted && error?.code !== 'ERR_CANCELED' && error?.name !== 'AbortError') {
          console.error('Homepage hero images could not be loaded:', error.message);
        }
      });
    return () => controller.abort();
  }, []);

  const activeSlide = heroSlides[activeSlideIndex] || FALLBACK_HERO_SLIDES[0];
  const showSlide = (nextIndex) => {
    setActiveSlideIndex((currentIndex) =>
      (currentIndex + nextIndex + heroSlides.length) % heroSlides.length
    );
  };

  return (
    <main className="home-page">
      <section
        className="hero"
        role="region"
        aria-label="The Nishree edit"
        aria-roledescription="carousel"
      >
        <Link
          to="/shop"
          className="hero-image-link"
          aria-label={`Explore ${activeSlide.title || 'the collection'}`}
        >
          <div className="hero-image-track" aria-hidden="true">
            <div className="hero-slide is-active" key={activeSlide.url}>
              {/* Account for object-fit cover scaling by hero height on portrait viewports. */}
              <ResponsiveImage
                src={activeSlide.url}
                alt={activeSlide.altText || ''}
                width="1672"
                height="941"
                sizes="(max-width: 600px) and (max-height: 768px) 1031px, (max-width: 600px) 135.7svh, (max-width: 900px) and (max-height: 768px) 1067px, (max-width: 900px) 139svh, (max-width: 1366px) and (max-aspect-ratio: 1.46/1) 146svh, 100vw"
                loading="eager"
                fetchPriority="high"
                decoding="async"
              />
            </div>
          </div>
        </Link>

        <div className="hero-content">
          <div className="hero-copy">
            <span className="hero-eyebrow">
              <span className="hero-eyebrow-line" aria-hidden="true" />
              THE NISHREE EDIT
              <span className="hero-eyebrow-line" aria-hidden="true" />
            </span>
            <h1 id="home-hero-title">Draped in grace,<br /><em>worn your way.</em></h1>
            <div className="hero-actions">
              <SpecularButton
                autoAnimate
                baseColor="#8c6d3f"
                blur={8}
                className="hero-cta hero-cta-primary discover-collection-btn"
                followMouse
                glow={1.1}
                idleIntensity={0.4}
                intensity={1.15}
                lineColor="#f5d48c"
                onClick={() => navigate('/shop')}
                proximity={260}
                radius={999}
                shineFade={40}
                shineSize={14}
                size="lg"
                speed={0.25}
                textColor="#fdf8ee"
                thickness={1.4}
                tint="#1c0d10"
                tintOpacity={0.35}
              >
                Discover the collection
                <ArrowUpRight size={17} aria-hidden="true" />
              </SpecularButton>
            </div>
          </div>
        </div>

        <div className="hero-controls" aria-label="Hero carousel controls">
          <button
            className="hero-control-button"
            type="button"
            onClick={() => showSlide(-1)}
            disabled={heroSlides.length < 2}
            aria-label="Previous hero image"
          >
            <ArrowLeft size={17} aria-hidden="true" />
          </button>
          <button
            className="hero-control-button"
            type="button"
            onClick={() => showSlide(1)}
            disabled={heroSlides.length < 2}
            aria-label="Next hero image"
          >
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>

        <span className="sr-only" aria-live="polite" aria-atomic="true">
          Slide {activeSlideIndex + 1} of {heroSlides.length}: {activeSlide.title}
        </span>
      </section>

      <Suspense fallback={<div className="home-discovery-loading" role="status">Preparing the latest saree edits…</div>}>
        <HomeDiscoverySections />
      </Suspense>
    </main>
  );
}