import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, useParams, useLocation, Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import './ShopPage.css';
import { catalogApi } from '../api/catalogApi';
import ProductCard from '../components/ProductCard';
import ProductFiltersSidebar from '../components/ProductFiltersSidebar';
import { EmptyState, ErrorState, SkeletonGrid } from '../components/States';
import CollectionPage from '../components/CollectionPage';
import ShopLanding from '../components/ShopLanding';
import { useSeoMeta } from '../utils/seo';

const sortValues = ['newest', 'oldest', 'featured', 'name-asc', 'name-desc', 'price-asc', 'price-desc', 'rating'];
const emptyLandingStatuses = {
  bestSellers: 'loading',
  featured: 'loading',
  facets: 'loading',
};
const isCancelledRequest = (error, signal) => signal?.aborted
  || error?.name === 'CanceledError'
  || error?.name === 'AbortError'
  || error?.code === 'ERR_CANCELED';
const draftFromSearchParams = (params) => ({
  search: params.get('search') || '',
  category: params.get('category') || '',
  material: params.get('material') || '',
  occasion: params.get('occasion') || '',
  color: params.get('color') || '',
  minPrice: params.get('minPrice') || '',
  maxPrice: params.get('maxPrice') || '',
  available: params.get('available') || '',
  minRating: params.get('minRating') || '',
  onSale: params.get('onSale') || '',
  sort: sortValues.includes(params.get('sort')) ? params.get('sort') : 'newest',
});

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
  const [filterFacets, setFilterFacets] = useState(null);
  const [filterFacetsError, setFilterFacetsError] = useState('');
  const [totalProductCount, setTotalProductCount] = useState(null);
  const [categoryCountResult, setCategoryCountResult] = useState({ key: '', counts: {}, error: '' });
  const [draft, setDraft] = useState(() => draftFromSearchParams(searchParams));
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const currentSearch = searchParams.get('search') || '';
  const currentCategory = slug || searchParams.get('category') || '';
  const currentMaterial = searchParams.get('material') || '';
  const currentOccasion = searchParams.get('occasion') || '';
  const currentColor = searchParams.get('color') || '';
  const available = searchParams.get('available') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const minRating = searchParams.get('minRating') || '';
  const onSale = searchParams.get('onSale') || '';
  const sort = sortValues.includes(searchParams.get('sort')) ? searchParams.get('sort') : 'newest';
  const categoryCountKey = JSON.stringify([
    currentSearch,
    currentMaterial,
    currentOccasion,
    currentColor,
    minPrice,
    maxPrice,
    minRating,
    available,
    onSale,
  ]);
  const hasCategoryCountFilters = Boolean(
    currentSearch || currentMaterial || currentOccasion || currentColor
    || minPrice || maxPrice || minRating || available || onSale,
  );
  const categoryCounts = categoryCountResult.key === categoryCountKey ? categoryCountResult.counts : {};
  const categoryCountError = categoryCountResult.key === categoryCountKey ? categoryCountResult.error : '';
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
    minRating,
    available,
    onSale,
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
    const controller = new AbortController();
    catalogApi.collectionStats(controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) setTotalProductCount(Number(response.productCount));
      })
      .catch((requestError) => {
        if (!isCancelledRequest(requestError, controller.signal)) setTotalProductCount(null);
      });
    return () => controller.abort();
  }, []);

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
      setFilterFacets(facets);
      setFilterFacetsError(facetsResult.status === 'rejected' ? 'Filter options could not be loaded.' : '');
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
    if (showShopLanding) return undefined;
    const controller = new AbortController();
    catalogApi.facets(controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) {
          setFilterFacets(response.facets || null);
          setFilterFacetsError('');
        }
      })
      .catch((requestError) => {
        if (!isCancelledRequest(requestError, controller.signal)) {
          setFilterFacets(null);
          setFilterFacetsError('Filter options could not be loaded.');
        }
      });
    return () => controller.abort();
  }, [showShopLanding, slug]);

  useEffect(() => {
    if (!categories.length || slug || !hasCategoryCountFilters) return undefined;

    const controller = new AbortController();
    const categoryCountFilters = {
      search: currentSearch || undefined,
      material: currentMaterial || undefined,
      occasion: currentOccasion || undefined,
      color: currentColor || undefined,
      minPrice: minPrice || undefined,
      maxPrice: maxPrice || undefined,
      minRating: minRating || undefined,
      available: available || undefined,
      onSale: onSale || undefined,
      limit: 1,
    };
    Promise.all(categories.map(async (item) => {
      const response = await catalogApi.products(
        { ...categoryCountFilters, category: item.slug },
        controller.signal,
      );
      return [item.slug, response.pagination?.total ?? 0];
    })).then((counts) => {
      if (controller.signal.aborted) return;
      setCategoryCountResult({ key: categoryCountKey, counts: Object.fromEntries(counts), error: '' });
    }).catch((requestError) => {
      if (!isCancelledRequest(requestError, controller.signal)) {
        setCategoryCountResult({ key: categoryCountKey, counts: {}, error: 'Category counts could not be refreshed.' });
      }
    });
    return () => controller.abort();
  }, [categories, categoryCountKey, currentSearch, currentMaterial, currentOccasion, currentColor, minPrice, maxPrice, minRating, available, onSale, hasCategoryCountFilters, slug]);

  useEffect(() => {
    const syncDraftFromHistory = () => {
      setDraft(draftFromSearchParams(new URLSearchParams(window.location.search)));
    };
    window.addEventListener('popstate', syncDraftFromHistory);
    return () => window.removeEventListener('popstate', syncDraftFromHistory);
  }, []);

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
      minRating: minRating || undefined,
      available: available || undefined,
      onSale: onSale || undefined,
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
  }, [page, currentSearch, currentCategory, currentMaterial, currentOccasion, currentColor, minPrice, maxPrice, minRating, available, onSale, sort, slug, attempt, requestKey]);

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

  const activeFilterCount = useMemo(
    () => [currentSearch, !slug && currentCategory, currentMaterial, currentOccasion, currentColor, minPrice || maxPrice, minRating, available, onSale].filter(Boolean).length,
    [currentSearch, currentCategory, currentMaterial, currentOccasion, currentColor, minPrice, maxPrice, minRating, available, onSale, slug],
  );
  const commitDraft = (nextDraft, closeFilters = false) => {
    const next = {};
    Object.entries(nextDraft).forEach(([key, value]) => { if (String(value).trim()) next[key] = String(value).trim(); });
    const minBound = Number(filterFacets?.priceRange?.minimum);
    const maxBound = Number(filterFacets?.priceRange?.maximum);
    if (Number.isFinite(minBound) && Number(nextDraft.minPrice) <= minBound) delete next.minPrice;
    if (Number.isFinite(maxBound) && Number(nextDraft.maxPrice) >= maxBound) delete next.maxPrice;
    if (slug) delete next.category;
    setDraft(nextDraft);
    setSearchParams(next);
    if (closeFilters) setFiltersOpen(false);
  };
  const apply = (event) => {
    event.preventDefault();
    commitDraft(draft, true);
  };
  const clear = () => {
    setDraft({ search: '', category: '', material: '', occasion: '', color: '', minPrice: '', maxPrice: '', available: '', minRating: '', onSale: '', sort: 'newest' });
    setSearchParams(slug ? {} : { sort: 'newest' });
  };
  const removeFilter = (key) => {
    const next = new URLSearchParams(searchParams);
    if (key === 'price') {
      next.delete('minPrice');
      next.delete('maxPrice');
    } else {
      next.delete(key);
    }
    next.delete('page');
    setDraft(draftFromSearchParams(next));
    setSearchParams(next);
  };
  const changeSort = (nextSort) => {
    setDraft((current) => ({ ...current, sort: nextSort }));
    const next = new URLSearchParams(searchParams);
    if (nextSort === 'newest') next.delete('sort');
    else next.set('sort', nextSort);
    next.delete('page');
    setSearchParams(next);
  };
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
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setFiltersOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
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
        <h2>All products</h2>
        <p>Thoughtfully selected sarees, ready to find their place in your wardrobe. Refine by fabric, colour, occasion or price.</p>
      </div>
    )}
    {collection ? <CollectionPage collection={collection} /> : <div className="shop-heading"><div className="breadcrumbs"><Link to="/">Home</Link><span>/</span><span>{category?.name || 'The collection'}</span></div><span className="eyebrow">NISHREE ATTIRE · THE COLLECTION</span><h1>{category?.name || 'Sarees for the moments that matter.'}</h1><p>{category?.description || 'Discover the pieces currently available in the Nishree Attire collection.'}</p></div>}
    <ProductFiltersSidebar
      appliedFilters={{
        search: currentSearch,
        category: currentCategory,
        material: currentMaterial,
        occasion: currentOccasion,
        color: currentColor,
        minPrice,
        maxPrice,
        minRating,
        available,
        onSale,
      }}
      categories={categories}
      categoryCounts={categoryCounts}
      categoryCountError={categoryCountError}
      facets={filterFacets}
      facetsError={filterFacetsError}
      draft={draft}
      onDraftChange={setDraft}
      onCommit={commitDraft}
      onApply={apply}
      onClear={clear}
      onRemove={removeFilter}
      activeFilterCount={activeFilterCount}
      resultCount={pagination?.total ?? products.length}
      totalCount={totalProductCount}
      loading={loading}
      sort={sort}
      onSortChange={changeSort}
      filtersOpen={filtersOpen}
      onToggleFilters={() => setFiltersOpen((open) => !open)}
      lockedCategory={Boolean(slug)}
    >
      {loading ? <SkeletonGrid count={8} /> : error ? <ErrorState message={error} onRetry={() => { setAttempt((value) => value + 1); }} /> : products.length ? <>
        <div className="product-grid shop-product-grid" role="region" aria-label="Shop products">
          {products.map((product, index) => <ProductCard key={product._id} product={product} index={index} priorityImage={index === 0} revealDelay={(index % 4) * 0.035} />)}
        </div>
        {pagination?.totalPages > 1 && <nav className="pagination" aria-label="Product pages"><button type="button" className="button button-quiet" onClick={() => changePage(page - 1)} disabled={page <= 1}><ArrowLeft size={15} /> Previous</button><span>Page {pagination.page} of {pagination.totalPages}</span><button type="button" className="button button-quiet" onClick={() => changePage(page + 1)} disabled={page >= pagination.totalPages}>Next <ArrowRight size={15} /></button></nav>}
      </> : <EmptyState title="No pieces found in this edit."><span>Try a different search or clear the filters to see the full collection.</span><button className="button button-outline" type="button" onClick={clear}>Clear filters</button></EmptyState>}
    </ProductFiltersSidebar>
  </div>;
}
