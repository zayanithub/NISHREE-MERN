import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, HeartHandshake, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { catalogApi } from '../../api/catalogApi';
import { blogApi } from '../../api/blogApi';
import { newsletterApi } from '../../api/newsletterApi';
import { normalizeApiError } from '../../api/client';
import { formatDate, productImage } from '../../utils/format';
import { readingTime } from '../../utils/blogExperience';
import { productMatchesSareeColor } from '../../utils/sareeColor';
import HomeProductCarousel from './HomeProductCarousel';
import ProductCard from '../ProductCard';
import ResponsiveImage from '../ResponsiveImage';
import './HomeDiscoverySections.css';

const colorOptions = [
  { name: 'Red', value: '#8A1C2A', slug: 'red' },
  { name: 'Pink', value: '#C45E7B', slug: 'pink' },
  { name: 'Blue', value: '#334C78', slug: 'blue' },
  { name: 'Green', value: '#42614B', slug: 'green' },
  { name: 'Gold', value: '#B08D4F', slug: 'gold' },
  { name: 'Pastel', value: '#E8D7C2', slug: 'pastel' },
  { name: 'Cream / Beige', value: '#D9C6A7', slug: 'cream-beige' },
  { name: 'Black', value: '#292523', slug: 'black' },
];

const cancelled = (error, signal) => signal?.aborted
  || error?.name === 'CanceledError'
  || error?.name === 'AbortError'
  || error?.code === 'ERR_CANCELED';

function HomeSectionHeading({ kicker, title, description, link, linkText }) {
  return (
    <div className="home-discovery-heading">
      <div>
        <span className="eyebrow">{kicker}</span>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {link && (
        <Link className="text-link" to={link}>
          {linkText}
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

function HomeColorDiscovery() {
  const [selectedColor, setSelectedColor] = useState('Red');
  const [colorProducts, setColorProducts] = useState([]);
  const [colorStatus, setColorStatus] = useState('loading');
  const [colorAttempt, setColorAttempt] = useState(0);
  const [loadedColor, setLoadedColor] = useState('');
  const [loadedAttempt, setLoadedAttempt] = useState(-1);
  const colorSlug = colorOptions.find(({ name }) => name === selectedColor)?.slug;
  const colorLoading = loadedColor !== selectedColor || loadedAttempt !== colorAttempt;

  useEffect(() => {
    const controller = new AbortController();
    catalogApi.products(
      { page: 1, limit: 8, sort: 'newest', color: colorSlug },
      controller.signal,
    )
      .then((response) => {
        if (controller.signal.aborted) return;
        const products = Array.isArray(response.products) ? response.products : [];
        setColorProducts(selectedColor
          ? products.filter((product) => productMatchesSareeColor(product, selectedColor))
          : products);
        setLoadedColor(selectedColor);
        setLoadedAttempt(colorAttempt);
        setColorStatus('ready');
      })
      .catch((error) => {
        if (!cancelled(error, controller.signal)) {
          setLoadedColor(selectedColor);
          setLoadedAttempt(colorAttempt);
          setColorStatus('error');
        }
      });
    return () => controller.abort();
  }, [selectedColor, colorSlug, colorAttempt]);

  return (
    <section className="home-color-section" aria-labelledby="home-color-title">
      <div className="home-color-inner section-shell">
        <div className="home-color-heading">
          <span className="eyebrow">Find your shade</span>
          <h2 id="home-color-title">Shop by Color</h2>
          <p>Explore sarees in the hues you love, from vivid classics to soft pastels.</p>
        </div>

        <div className="home-color-options" role="group" aria-label="Choose a saree color">
          {colorOptions.map((color) => (
            <button
              className="home-color-option"
              type="button"
              key={color.name}
              aria-pressed={selectedColor === color.name}
              aria-label={`Show ${color.name} sarees`}
              onClick={() => setSelectedColor(color.name)}
            >
              <span
                className="home-color-swatch"
                style={{
                  '--swatch-color': color.value,
                  '--swatch-foreground': ['Pastel', 'Gold', 'Cream / Beige'].includes(color.name) ? '#35101C' : '#fff',
                }}
              >
                {selectedColor === color.name && <Check size={18} aria-hidden="true" />}
              </span>
              <span>{color.name}</span>
            </button>
          ))}
        </div>

        <div className="home-color-results-heading">
          <p aria-live="polite">
            {colorLoading
              ? `Finding ${selectedColor ? `${selectedColor.toLowerCase()} ` : ''}sarees…`
              : `${colorProducts.length} ${selectedColor ? `${selectedColor.toLowerCase()} ` : ''}${colorProducts.length === 1 ? 'saree' : 'sarees'}`}
          </p>
          {selectedColor && (
            <button type="button" className="home-color-reset" onClick={() => setSelectedColor('')}>
              All colors
            </button>
          )}
        </div>
        {colorLoading ? (
          <div className="home-color-state" role="status">Loading sarees in this color…</div>
        ) : colorStatus === 'error' ? (
          <div className="home-color-state" role="alert">
            <span>We could not load these sarees right now.</span>
            <button type="button" onClick={() => setColorAttempt((attempt) => attempt + 1)}>Try again</button>
          </div>
        ) : colorProducts.length ? (
          <div className="home-color-product-grid">
            {colorProducts.slice(0, 4).map((product, index) => (
              <ProductCard key={product._id || product.slug} product={product} index={index} />
            ))}
          </div>
        ) : (
          <div className="home-color-state" role="status">
            No {selectedColor ? `${selectedColor.toLowerCase()} ` : ''}sarees are available at the moment. Try another shade or browse all colors.
          </div>
        )}
        <Link
          className="home-color-cta"
          to={selectedColor ? `/shop?color=${encodeURIComponent(colorSlug)}` : '/shop'}
        >
          {selectedColor ? `Explore all ${selectedColor} sarees` : 'Explore all sarees'}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

function HomeCommunitySection() {
  const [newsletter, setNewsletter] = useState({
    email: '',
    consent: false,
    status: 'idle',
    message: '',
  });

  const handleNewsletterSubmit = async (event) => {
    event.preventDefault();
    setNewsletter((current) => ({ ...current, status: 'submitting', message: '' }));

    try {
      const response = await newsletterApi.subscribe({
        email: newsletter.email,
        consent: newsletter.consent,
      });
      setNewsletter((current) => ({
        ...current,
        status: 'success',
        message: response.message || 'You are subscribed to Nishree Attire updates.',
      }));
    } catch (error) {
      setNewsletter((current) => ({
        ...current,
        status: 'error',
        message: normalizeApiError(error).message,
      }));
    }
  };

  const highlights = [
    { Icon: Sparkles, title: 'Curated with care', detail: 'Sarees for celebrations and everyday.' },
    { Icon: Truck, title: 'Thoughtful delivery', detail: 'Updates from checkout to arrival.' },
    { Icon: ShieldCheck, title: 'Checkout with confidence', detail: 'Secure payment choices, clearly shown.' },
    { Icon: HeartHandshake, title: 'Personal guidance', detail: 'We are happy to help you choose.' },
  ];

  return (
    <section className="home-community-section" aria-labelledby="home-community-title">
      <ul className="home-community-highlights" aria-label="Shopping with Nishree">
        {highlights.map(({ Icon, title, detail }) => (
          <li className="home-community-highlight" key={title}>
            <Icon size={21} strokeWidth={1.5} aria-hidden="true" />
            <span>
              <strong>{title}</strong>
              <small>{detail}</small>
            </span>
          </li>
        ))}
      </ul>

      <div className="home-community-banner">
        <ResponsiveImage
          pictureClassName="home-community-image"
          src="/homepage-images/hero-maroon-temple.webp"
          responsiveKey="/homepage-images/hero-maroon-temple.webp"
          alt=""
          loading="lazy"
          decoding="async"
          width="1672"
          height="941"
          sizes="(max-width: 480px) 220vw, (max-width: 760px) 140vw, 100vw"
        />
        <span className="home-community-shade" aria-hidden="true" />
        <div className="home-community-content">
          <span className="home-community-eyebrow">A note from Nishree</span>
          <h2 id="home-community-title">Stay close to the stories we share.</h2>
          <p>Be the first to hear about new arrivals, styling notes, and the sarees we love.</p>

          <form className="home-newsletter-form" onSubmit={handleNewsletterSubmit}>
            <div className="home-newsletter-fields">
              <label className="sr-only" htmlFor="home-newsletter-email">Your email address</label>
              <input
                id="home-newsletter-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="Your email address"
                value={newsletter.email}
                onChange={(event) => setNewsletter((current) => ({
                  ...current,
                  email: event.target.value,
                }))}
                required
                disabled={newsletter.status === 'submitting'}
              />
              <button type="submit" disabled={newsletter.status === 'submitting'}>
                {newsletter.status === 'submitting' ? 'Joining…' : 'Subscribe'}
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
            <label className="home-newsletter-consent">
              <input
                type="checkbox"
                name="consent"
                checked={newsletter.consent}
                onChange={(event) => setNewsletter((current) => ({
                  ...current,
                  consent: event.target.checked,
                }))}
                required
                disabled={newsletter.status === 'submitting'}
              />
              <span>Email me Nishree’s new arrivals, styling notes, and stories.</span>
            </label>
            {newsletter.message && (
              <p
                className={`home-newsletter-message is-${newsletter.status}`}
                role={newsletter.status === 'error' ? 'alert' : 'status'}
              >
                {newsletter.message}
              </p>
            )}
          </form>

        </div>
      </div>
    </section>
  );
}

export default function HomeDiscoverySections() {
  const [bestSellers, setBestSellers] = useState([]);
  const [newArrivals, setNewArrivals] = useState([]);
  const [newArrivalsStatus, setNewArrivalsStatus] = useState('loading');
  const [newArrivalsAttempt, setNewArrivalsAttempt] = useState(0);
  const [journalPosts, setJournalPosts] = useState([]);
  const [journalStatus, setJournalStatus] = useState('loading');
  const [journalAttempt, setJournalAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    catalogApi.bestSellers({ limit: 8 }, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setBestSellers(Array.isArray(response.products) ? response.products : []);
      })
      .catch((error) => {
        if (!cancelled(error, controller.signal)) setBestSellers([]);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    catalogApi.products({ page: 1, limit: 8, sort: 'newest' }, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setNewArrivals(Array.isArray(response.products) ? response.products : []);
        setNewArrivalsStatus('ready');
      })
      .catch((error) => {
        if (!cancelled(error, controller.signal)) setNewArrivalsStatus('error');
      });
    return () => controller.abort();
  }, [newArrivalsAttempt]);

  useEffect(() => {
    const controller = new AbortController();
    blogApi.posts({ category: 'all', sort: 'latest', page: 1, limit: 3 }, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setJournalPosts(Array.isArray(response.posts) ? response.posts.slice(0, 3) : []);
        setJournalStatus('ready');
      })
      .catch((error) => {
        if (!cancelled(error, controller.signal)) setJournalStatus('error');
      });
    return () => controller.abort();
  }, [journalAttempt]);

  const trendingCollections = useMemo(() => {
    const seen = new Set();
    return bestSellers.filter((product) => {
      const category = product.category;
      if (!category?.slug || seen.has(category.slug)) return false;
      seen.add(category.slug);
      return true;
    }).slice(0, 4);
  }, [bestSellers]);

  return (
    <>
      <HomeProductCarousel
        id="home-new-arrivals"
        title="New Arrivals"
        kicker="Just added to the collection"
        description="Meet the newest pieces currently available at Nishree."
        products={newArrivals}
        status={newArrivalsStatus}
        onRetry={() => {
          setNewArrivalsStatus('loading');
          setNewArrivalsAttempt((value) => value + 1);
        }}
        revealDistance={0}
        revealInitialScale={1}
        link="/shop?sort=newest"
        linkText="See all new arrivals"
      />

      <HomeColorDiscovery />

      {bestSellers.length > 0 && (
        <HomeProductCarousel
          id="home-best-sellers"
          title="Beloved Pieces"
          kicker="A little more loved"
          description="Sought-after pieces from the collection, chosen by our customers."
          products={bestSellers}
          link="/shop?sort=featured"
          linkText="Explore the collection"
        />
      )}

      {trendingCollections.length > 0 && (
        <section className="home-trending-section section-shell">
          <HomeSectionHeading
            kicker="The collection in motion"
            title="Trending Collections"
            description="Discover collection edits represented among our best-selling pieces."
            link="/shop"
            linkText="Browse all"
          />
          <div className="home-trending-grid">
            {trendingCollections.map((product) => (
              <Link
                className="home-trending-card"
                to={`/collections/${product.category.slug}`}
                key={product.category.slug}
              >
                <ResponsiveImage
                  src={productImage(product)}
                  alt={product.imageAltText || product.category.name}
                  loading="lazy"
                  decoding="async"
                  width="700"
                  height="850"
                  sizes="(max-width: 700px) 85vw, 35vw"
                />
                <span className="home-trending-overlay" aria-hidden="true" />
                <span className="home-trending-copy">
                  <small>THE NISHREE EDIT</small>
                  <strong>{product.category.name}</strong>
                </span>
                <span className="home-trending-arrow" aria-hidden="true">
                  <ArrowUpRight size={17} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="home-journal-section section-shell" aria-labelledby="home-journal-title">
        <div className="home-discovery-heading">
          <div>
            <span className="eyebrow">Notes on the drape</span>
            <h2 id="home-journal-title">Stories of Elegance</h2>
          </div>
          <Link className="text-link" to="/blogs">
            Visit the journal
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        {journalStatus === 'loading' ? (
          <div className="home-journal-state" role="status">Gathering stories from the journal…</div>
        ) : journalStatus === 'error' ? (
          <div className="home-journal-state" role="alert">
            <span>The journal is taking a brief pause.</span>
            <button
              type="button"
              onClick={() => {
                setJournalStatus('loading');
                setJournalAttempt((value) => value + 1);
              }}
            >
              Try again
            </button>
          </div>
        ) : journalPosts.length ? (
          <div className="home-journal-grid">
            {journalPosts.map((post) => (
              <article className="home-journal-card" key={post._id || post.slug}>
                <Link
                  to={`/blogs/${post.slug}`}
                  className="home-journal-image"
                  aria-label={`Read ${post.title}`}
                >
                  <img
                    src={post.heroImage}
                    alt={post.heroImageAlt || post.title}
                    loading="lazy"
                    decoding="async"
                  />
                </Link>
                <div className="home-journal-meta">
                  <span>{post.category}</span>
                  <span>{post.readingMinutes || readingTime(post.contentBlocks)} min read</span>
                </div>
                <time dateTime={post.publishAt}>{formatDate(post.publishAt)}</time>
                <h3><Link to={`/blogs/${post.slug}`}>{post.title}</Link></h3>
                <p>{post.excerpt}</p>
              </article>
            ))}
          </div>
        ) : (
          <div className="home-journal-state">A new story will find its way here soon.</div>
        )}
      </section>

      <HomeCommunitySection />
    </>
  );
}
