import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, useParams, useLocation, Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, SlidersHorizontal, X } from 'lucide-react';
import './ShopPage.css';
import { catalogApi } from '../api/catalogApi';
import ProductCard from '../components/ProductCard';
import { EmptyState, ErrorState, SkeletonGrid } from '../components/States';
import { Reveal } from '../components/Reveal';
import CollectionPage from '../components/CollectionPage';
import ShopLanding from '../components/ShopLanding';
import { useSeoMeta } from '../utils/seo';

const sortValues = ['newest', 'oldest', 'featured', 'name-asc', 'name-desc', 'price-asc', 'price-desc'];
const emptyLandingStatuses = {
  bestSellers: 'loading',
  featured: 'loading',
  facets: 'loading',
};
const isCancelledRequest = (error, signal) => signal?.aborted
  || error?.name === 'CanceledError'
  || error?.name === 'AbortError'
  || error?.code === 'ERR_CANCELED';

export default function ShopPage() {
  const { slug } = useParams();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoryError, setCategoryError] = useState('');
  const [categoryAttempt, setCategoryAttempt] = useState(0);
  const [collectionResult, setCollectionResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [landingAttempt, setLandingAttempt] = useState(0);
  const [landingStatuses, setLandingStatuses] = useState(emptyLandingStatuses);
  const [landingData, setLandingData] = useState(() => ({
    bestSellers: [],
    featured: [],
    facets: null,
  }));
  const [draft, setDraft] = useState(() => ({
    search: searchParams.get('search') || '',
    category: searchParams.get('category') || '',
    material: searchParams.get('material') || '',
    occasion: searchParams.get('occasion') || '',
    color: searchParams.get('color') || '',
    minPrice: searchParams.get('minPrice') || '',
    maxPrice: searchParams.get('maxPrice') || '',
    available: searchParams.get('available') || '',
    sort: sortValues.includes(searchParams.get('sort')) ? searchParams.get('sort') : 'newest',
  }));
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const currentSearch = searchParams.get('search') || '';
  const currentCategory = slug || searchParams.get('category') || '';
  const currentMaterial = searchParams.get('material') || '';
  const currentOccasion = searchParams.get('occasion') || '';
  const currentColor = searchParams.get('color') || '';
  const available = searchParams.get('available') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const sort = sortValues.includes(searchParams.get('sort')) ? searchParams.get('sort') : 'newest';
  const showShopLanding = !slug && searchParams.toString() === '';
  const requestKey = JSON.stringify([
    page,
    currentSearch,
    currentCategory,
    currentMaterial,
    currentOccasion,
    currentColor,
    minPrice,
    maxPrice,
    available,
    sort,
    slug,
    attempt,
  ]);
  const currentCollectionResult = collectionResult?.key === requestKey
    ? collectionResult
    : null;
  const products = currentCollectionResult?.products || [];
  const pagination = currentCollectionResult?.pagination || null;
  const category = currentCollectionResult?.category || null;
  const loading = !currentCollectionResult;
  const error = currentCollectionResult?.error || '';
  const collection = useMemo(() => category ? {
    ...category,
    bannerImage: category.image?.url || '',
    parent: category.parentCategory || null,
    children: [],
  } : null, [category]);

  useEffect(() => {
    if (slug) return undefined;
    const controller = new AbortController();
    catalogApi.allCategories(controller.signal)
      .then((categoryResponse) => {
        if (controller.signal.aborted) return;
        const availableCategories = (categoryResponse.categories || [])
          .filter((item) => Number(item.productCount) > 0);
        setCategories(availableCategories);
        setCategoryError('');
        setCategoriesLoading(false);
      })
      .catch((requestError) => {
        if (!isCancelledRequest(requestError, controller.signal)) {
          setCategories([]);
          setCategoryError(requestError.response?.data?.message || 'We could not confirm which categories currently contain products.');
          setCategoriesLoading(false);
        }
      });
    return () => controller.abort();
  }, [slug, categoryAttempt]);

  useEffect(() => {
    if (!showShopLanding) return undefined;
    const controller = new AbortController();
    Promise.allSettled([
      catalogApi.bestSellers({ limit: 8 }, controller.signal),
      catalogApi.products({ page: 1, limit: 8, isFeatured: true, sort: 'featured' }, controller.signal),
      catalogApi.facets(controller.signal),
    ]).then(([bestSellersResult, featuredResult, facetsResult]) => {
      if (controller.signal.aborted) return;
      const bestSellers = bestSellersResult.status === 'fulfilled' ? (bestSellersResult.value.products || []) : [];
      const featured = featuredResult.status === 'fulfilled' ? (featuredResult.value.products || []) : [];
      const facets = facetsResult.status === 'fulfilled' ? (facetsResult.value.facets || null) : null;
      setLandingData({ bestSellers, featured, facets });
      setLandingStatuses((current) => ({
        ...current,
        bestSellers: bestSellersResult.status === 'fulfilled' ? 'ready' : 'error',
        featured: featuredResult.status === 'fulfilled' ? 'ready' : 'error',
        facets: facetsResult.status === 'fulfilled' ? 'ready' : 'error',
      }));
    });
    return () => controller.abort();
  }, [showShopLanding, landingAttempt]);

  useEffect(() => {
    const controller = new AbortController();
    const categoryRequest = slug
      ? catalogApi.category(slug, controller.signal).catch((requestError) => {
        if (requestError.response?.status === 404) return null;
        throw requestError;
      })
      : Promise.resolve(null);
    const productRequest = catalogApi.products({
      page,
      limit: 12,
      search: currentSearch || undefined,
      category: currentCategory || undefined,
      material: currentMaterial || undefined,
      occasion: currentOccasion || undefined,
      color: currentColor || undefined,
      minPrice: minPrice || undefined,
      maxPrice: maxPrice || undefined,
      available: available || undefined,
      sort,
    }, controller.signal).catch((requestError) => {
      if (requestError.response?.status === 404 && currentCategory) {
        return {
          products: [],
          pagination: { page, limit: 12, total: 0, totalPages: 0 },
        };
      }
      throw requestError;
    });
    Promise.all([
      productRequest,
      categoryRequest,
    ]).then(([data, categoryData]) => {
      if (controller.signal.aborted) return;
      setCollectionResult({
        key: requestKey,
        products: data.products || [],
        pagination: data.pagination || null,
        category: categoryData?.category || null,
        error: '',
      });
    }).catch((fetchError) => {
      if (!controller.signal.aborted) {
        setCollectionResult({
          key: requestKey,
          products: [],
          pagination: null,
          category: null,
          error: fetchError.response?.data?.message || 'We could not load the collection. Please try again.',
        });
      }
    });
    return () => controller.abort();
  }, [page, currentSearch, currentCategory, currentMaterial, currentOccasion, currentColor, minPrice, maxPrice, available, sort, slug, attempt, requestKey]);

  useSeoMeta({
    title: slug
      ? collection?.seoTitle || category?.seoTitle || `${category?.name || 'Saree collection'} | Nishree Attire`
      : 'Shop Sarees Online | Nishree Attire',
    description: slug
      ? collection?.seoDescription || category?.seoDescription || category?.description || 'Discover sarees selected by Nishree Attire.'
      : 'Shop sarees online at Nishree Attire. Explore silk, cotton and designer sarees selected for thoughtful style and graceful draping.',
    path: location.pathname,
    robots: searchParams.toString() ? 'noindex,follow' : 'index,follow',
  });

  const activeFilterCount = useMemo(() => [currentSearch, !slug && currentCategory, currentMaterial, currentOccasion, currentColor, minPrice, maxPrice, available].filter(Boolean).length, [currentSearch, currentCategory, currentMaterial, currentOccasion, currentColor, minPrice, maxPrice, available, slug]);
  const apply = (event) => {
    event.preventDefault();
    const next = {};
    Object.entries(draft).forEach(([key, value]) => { if (String(value).trim()) next[key] = String(value).trim(); });
    if (slug) delete next.category;
    setSearchParams(next);
    setFiltersOpen(false);
  };
  const clear = () => { setDraft({ search: '', category: '', material: '', occasion: '', color: '', minPrice: '', maxPrice: '', available: '', sort: 'newest' }); setSearchParams(slug ? {} : { sort: 'newest' }); };
  const changePage = (next) => { const params = new URLSearchParams(searchParams); if (next <= 1) params.delete('page'); else params.set('page', String(next)); setSearchParams(params); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const retryCategories = () => {
    setCategoriesLoading(true);
    setCategoryError('');
    setCategoryAttempt((value) => value + 1);
  };
  const retryLandingContent = () => {
    setLandingStatuses(emptyLandingStatuses);
    setLandingAttempt((value) => value + 1);
  };

  useEffect(() => {
    if (!filtersOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setFiltersOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [filtersOpen]);

  return <div className={`page-wrap shop-page${showShopLanding ? ' is-landing' : ''}`}>
    {showShopLanding && <ShopLanding
      categories={categories}
      categoriesLoading={categoriesLoading}
      categoryError={categoryError}
      onRetryCategories={retryCategories}
      bestSellers={landingData.bestSellers}
      bestSellerStatus={landingStatuses.bestSellers}
      onRetryBestSellers={retryLandingContent}
      featured={landingData.featured}
      featuredStatus={landingStatuses.featured}
      onRetryFeatured={retryLandingContent}
      facets={landingData.facets}
      facetsStatus={landingStatuses.facets}
      onRetryContent={retryLandingContent}
    />}
    {showShopLanding && (
      <div className="shop-results-heading">
        <span className="eyebrow">THE NISHREE EDIT</span>
        <h2>Explore the collection</h2>
        <p>Thoughtfully selected sarees, ready to find their place in your wardrobe. Refine by fabric, colour, occasion or price.</p>
      </div>
    )}
    {collection ? <CollectionPage collection={collection} /> : <div className="shop-heading"><div className="breadcrumbs"><Link to="/">Home</Link><span>/</span><span>{category?.name || 'The collection'}</span></div><span className="eyebrow">NISHREE ATTIRE · THE COLLECTION</span><h1>{category?.name || 'Sarees for the moments that matter.'}</h1><p>{category?.description || 'Discover the pieces currently available in the Nishree Attire collection.'}</p></div>}
    <div className="shop-layout">
    <aside id="shop-filter-panel" className={`shop-filter-sidebar${filtersOpen ? ' is-open' : ''}`}>
      {filtersOpen && <button type="button" className="shop-filter-backdrop" aria-label="Close filters" onClick={() => setFiltersOpen(false)} />}
      <form className="shop-filters" aria-label="Product filters" onSubmit={apply}>
        <div className="filters-top">
          <div>
            <h2>Refine your search</h2>
            {activeFilterCount > 0 && <span className="filters-active-count">{activeFilterCount} active</span>}
          </div>
          <button type="button" className="icon-button filter-close" aria-label="Close filters" onClick={() => setFiltersOpen(false)}><X size={18} /></button>
        </div>

        <details className="shop-filter-group" open>
          <summary>Find a piece</summary>
          <label>Search<input value={draft.search} onChange={(event) => setDraft({ ...draft, search: event.target.value })} placeholder="A colour, a feeling, a name" /></label>
          {!slug && <label>Category<select value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })}><option value="">All categories</option>{categories.map((item) => <option value={item.slug} key={item._id}>{item.name}</option>)}</select></label>}
        </details>

        <details className="shop-filter-group">
          <summary>Fabric, colour & occasion</summary>
          <label>Fabric<input value={draft.material} onChange={(event) => setDraft({ ...draft, material: event.target.value })} placeholder="Search materials" /></label>
          <label>Occasion<input value={draft.occasion} onChange={(event) => setDraft({ ...draft, occasion: event.target.value })} placeholder="Wedding, festive, everyday" /></label>
          <label>Colour<input value={draft.color} onChange={(event) => setDraft({ ...draft, color: event.target.value })} placeholder="Search colours" /></label>
        </details>

        <details className="shop-filter-group">
          <summary>Availability & price</summary>
          <fieldset className="filter-availability">
            <legend>Availability</legend>
            {[
              { value: '', label: 'All pieces' },
              { value: 'true', label: 'In stock' },
              { value: 'false', label: 'Out of stock' },
            ].map((option) => (
              <label className={`filter-radio-option${draft.available === option.value ? ' is-selected' : ''}`} key={option.label}>
                <input
                  type="radio"
                  name="availability"
                  value={option.value}
                  checked={draft.available === option.value}
                  onChange={(event) => setDraft({ ...draft, available: event.target.value })}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="filter-price-range">
            <legend>Price range · INR</legend>
            <label className="sr-only" htmlFor="min-price">Minimum price</label>
            <input id="min-price" inputMode="numeric" type="number" min="0" placeholder="From" value={draft.minPrice} onChange={(event) => setDraft({ ...draft, minPrice: event.target.value })} />
            <span aria-hidden="true">to</span>
            <label className="sr-only" htmlFor="max-price">Maximum price</label>
            <input id="max-price" inputMode="numeric" type="number" min="0" placeholder="To" value={draft.maxPrice} onChange={(event) => setDraft({ ...draft, maxPrice: event.target.value })} />
          </fieldset>
        </details>

        <div className="filter-actions">
          <button type="button" className="text-link" onClick={clear}>Clear all</button>
          <button className="button button-primary" type="submit">Apply filters <ArrowRight size={15} /></button>
        </div>
      </form>
    </aside>
    <section className="shop-main"><div className="shop-toolbar"><span className="results-count" aria-live="polite">{loading ? 'Gathering the collection…' : `${pagination?.total ?? products.length} ${pagination?.total === 1 ? 'piece' : 'pieces'}`}</span><div className="toolbar-actions"><button type="button" className="filter-trigger" onClick={() => setFiltersOpen((open) => !open)} aria-expanded={filtersOpen} aria-controls="shop-filter-panel"><SlidersHorizontal size={16} /> Filters{activeFilterCount > 0 && <span>{activeFilterCount}</span>}</button><label className="sort-control">Sort by <select value={draft.sort} onChange={(event) => { setDraft((current) => ({ ...current, sort: event.target.value })); const next = new URLSearchParams(searchParams); next.set('sort', event.target.value); next.delete('page'); setSearchParams(next); }}><option value="featured">Featured</option><option value="price-asc">Price: Low to High</option><option value="price-desc">Price: High to Low</option><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name-asc">Name A–Z</option><option value="name-desc">Name Z–A</option></select></label></div></div>
    {loading ? <SkeletonGrid count={8} /> : error ? <ErrorState message={error} onRetry={() => { setAttempt((value) => value + 1); }} /> : products.length ? <>
    <div className="product-grid shop-product-grid" role="region" aria-label="Shop products">{products.map((product, index) => <Reveal key={product._id} delay={(index % 4) * 0.035}><ProductCard product={product} index={index} /></Reveal>)}</div>
    {pagination?.totalPages > 1 && <nav className="pagination" aria-label="Product pages"><button type="button" className="button button-quiet" onClick={() => changePage(page - 1)} disabled={page <= 1}><ArrowLeft size={15} /> Previous</button><span>Page {pagination.page} of {pagination.totalPages}</span><button type="button" className="button button-quiet" onClick={() => changePage(page + 1)} disabled={page >= pagination.totalPages}>Next <ArrowRight size={15} /></button></nav>}
    </> : <EmptyState title="No pieces found in this edit."><span>Try a different search or clear the filters to see the full collection.</span><button className="button button-outline" type="button" onClick={clear}>Clear filters</button></EmptyState>}
    </section>
    </div>
  </div>;
}
