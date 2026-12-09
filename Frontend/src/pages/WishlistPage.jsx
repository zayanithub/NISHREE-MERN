import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Leaf,
  Search,
  Share2,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useCart } from '../cart/useCart';
import { customerApi } from '../api/customerApi';
import { normalizeApiError } from '../api/client';
import { ErrorState, LoadingState } from '../components/States';
import ResponsiveImage from '../components/ResponsiveImage';
import { useWishlist } from '../wishlist/useWishlist';
import { formatPrice, productImage } from '../utils/format';
import './WishlistPage.css';

const PAGE_SIZE = 6;

const cartMatchFor = (cart, productId, variantId) => cart?.items?.find((item) => (
  String(item.product?._id) === String(productId)
  && String(item.variant?._id || '') === String(variantId || '')
));

const availableStock = (product, variant) => {
  if (variant) return Number(variant.availableQuantity || 0);
  if (product.variants?.length) {
    return product.variants.reduce((total, item) => total + Number(item.availableQuantity || 0), 0);
  }
  return Number(product.availableQuantity || 0);
};

function ProductCard({
  product,
  selected,
  selectedVariantId,
  busy,
  cartMatch,
  onSelect,
  onVariantChange,
  onRemove,
  onPurchase,
}) {
  const productId = String(product._id);
  const variants = product.variants || [];
  const selectedVariant = variants.find((variant) => String(variant._id) === selectedVariantId);
  const stock = availableStock(product, selectedVariant);
  const price = Number(selectedVariant?.finalPrice ?? product.salePrice ?? product.basePrice ?? 0);
  const listedPrice = Number(product.basePrice ?? price) + Number(selectedVariant?.priceAdjustment || 0);
  const discount = listedPrice > price ? Math.round(((listedPrice - price) / listedPrice) * 100) : 0;
  const image = productImage(product);
  const description = String(product.shortDescription || product.description || '').trim();
  const canPurchase = stock > 0 && (!variants.length || Boolean(selectedVariant));

  return (
    <article className={`wishlist-v2-card${selected ? ' is-selected' : ''}${busy ? ' is-busy' : ''}`}>
      <div className="wishlist-v2-card-media">
        <Link to={`/products/${product.slug}`} className="wishlist-v2-image-link" aria-label={`View ${product.name}`}>
          {image ? (
            <ResponsiveImage
              src={image}
              alt={product.imageAltText || product.name}
              loading="lazy"
              decoding="async"
              sizes="(max-width: 700px) 100vw, (max-width: 1200px) 32vw, 260px"
            />
          ) : (
            <span className="wishlist-v2-image-fallback" aria-hidden="true"><Leaf size={38} strokeWidth={1.2} /></span>
          )}
        </Link>
        <label className="wishlist-v2-select">
          <input
            type="checkbox"
            checked={selected}
            onChange={(event) => onSelect(productId, event.target.checked)}
            aria-label={`Select ${product.name}`}
          />
          <span className="wishlist-v2-checkbox" aria-hidden="true"><Check size={13} /></span>
        </label>
        {discount > 0 && <span className="wishlist-v2-discount">{discount}% off</span>}
        <span className={`wishlist-v2-stock${stock > 0 ? ' is-in-stock' : ' is-out-of-stock'}${stock > 0 && stock < 6 ? ' is-low-stock' : ''}`}>
          <span aria-hidden="true" />
          {stock < 1
            ? 'Currently unavailable'
            : variants.length > 0 && !selectedVariant
              ? 'Options available'
              : stock < 6
                ? `Only ${stock} left`
                : 'Ready to order'}
        </span>
        <button
          className="wishlist-v2-heart"
          type="button"
          onClick={() => void onRemove(product)}
          disabled={busy}
          aria-label={`Remove ${product.name} from wishlist`}
          title="Remove from wishlist"
        >
          <Heart size={18} fill="currentColor" aria-hidden="true" />
        </button>
      </div>

      <div className="wishlist-v2-product-copy">
        <div className="wishlist-v2-card-heading">
          <span className="wishlist-v2-category">{product.category?.name || product.material || 'Saved saree'}</span>
        </div>
        <Link to={`/products/${product.slug}`} className="wishlist-v2-product-name">{product.name}</Link>
        {(product.color || product.material) && (
          <p className="wishlist-v2-product-detail">
            {[product.color, product.material].filter(Boolean).join(' · ')}
          </p>
        )}
        <div className="wishlist-v2-price">
          <strong>{formatPrice(price, product.currency)}</strong>
          {listedPrice > price && <del>{formatPrice(listedPrice, product.currency)}</del>}
        </div>
        {description && <p className="wishlist-v2-description">{description}</p>}

        {variants.length > 0 && (
          <label className="wishlist-v2-variant-field">
            <span>Choose an option</span>
            <select
              value={selectedVariantId}
              onChange={(event) => onVariantChange(productId, event.target.value)}
              aria-label={`Choose a colour or option for ${product.name}`}
            >
              <option value="">Select a colour / option</option>
              {variants.map((variant) => (
                <option key={variant._id} value={variant._id} disabled={!variant.availableQuantity}>
                  {variant.name}
                  {variant.color ? ` · ${variant.color}` : ''}
                  {variant.blouseOption ? ` · ${variant.blouseOption.replaceAll('_', ' ')}` : ''}
                  {variant.availableQuantity ? '' : ' · Out of stock'}
                </option>
              ))}
            </select>
          </label>
        )}

        {cartMatch && (
          <span className="wishlist-v2-cart-note">
            <Check size={14} aria-hidden="true" /> In your bag · quantity {cartMatch.quantity}
          </span>
        )}
      </div>

      <div className="wishlist-v2-card-actions">
        <button
          className="wishlist-v2-button is-primary"
          type="button"
          onClick={() => void onPurchase(product, false)}
          disabled={busy || !canPurchase}
        >
          <ShoppingBag size={16} aria-hidden="true" />
          {busy ? 'Adding…' : cartMatch ? 'Add another' : 'Add to bag'}
        </button>
        <button
          className="wishlist-v2-button is-secondary"
          type="button"
          onClick={() => void onPurchase(product, true)}
          disabled={busy || !canPurchase}
        >
          Buy now <ArrowRight size={15} aria-hidden="true" />
        </button>
        {variants.length > 0 && !selectedVariant && stock > 0 && (
          <span className="wishlist-v2-option-hint">Choose an option to continue</span>
        )}
      </div>
    </article>
  );
}

export default function WishlistPage() {
  const { wishlist, loading, error, refresh, toggle } = useWishlist();
  const { cart, addItem, setDrawerOpen } = useCart();
  const navigate = useNavigate();
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [selectedVariants, setSelectedVariants] = useState({});
  const [search, setSearch] = useState('');
  const [availability, setAvailability] = useState('all');
  const [sort, setSort] = useState('recent');
  const [currentPage, setCurrentPage] = useState(1);
  const [busyProduct, setBusyProduct] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState('');
  const confirmDialogRef = useRef(null);

  const products = useMemo(
    () => wishlist?.products?.map((entry) => entry.product).filter(Boolean) || [],
    [wishlist?.products],
  );
  const addedAtByProduct = useMemo(() => new Map((wishlist?.products || []).map((entry) => {
    const timestamp = new Date(entry.addedAt).getTime();
    return [String(entry.product?._id || ''), Number.isFinite(timestamp) ? timestamp : 0];
  })), [wishlist?.products]);
  const visibleProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return products
      .filter((product) => !query || `${product.name || ''} ${product.material || ''} ${product.category?.name || ''}`.toLocaleLowerCase().includes(query))
      .filter((product) => {
        const inStock = availableStock(product) > 0;
        return availability === 'all' || (availability === 'available' ? inStock : !inStock);
      })
      .sort((first, second) => {
        if (sort === 'name') return String(first.name || '').localeCompare(String(second.name || ''));
        if (sort === 'recent') return (addedAtByProduct.get(String(second._id)) || 0) - (addedAtByProduct.get(String(first._id)) || 0);
        const firstPrice = Number(first.salePrice ?? first.basePrice ?? 0);
        const secondPrice = Number(second.salePrice ?? second.basePrice ?? 0);
        if (sort === 'price-low') return firstPrice - secondPrice;
        if (sort === 'price-high') return secondPrice - firstPrice;
        return 0;
      });
  }, [addedAtByProduct, availability, products, search, sort]);
  const pageCount = Math.max(1, Math.ceil(visibleProducts.length / PAGE_SIZE));
  const displayedPage = Math.min(currentPage, pageCount);
  const pageProducts = visibleProducts.slice((displayedPage - 1) * PAGE_SIZE, displayedPage * PAGE_SIZE);
  const productIds = useMemo(() => new Set(products.map((product) => String(product._id))), [products]);
  const activeSelectedIds = useMemo(
    () => new Set([...selectedIds].filter((id) => productIds.has(id))),
    [productIds, selectedIds],
  );
  const selectedProducts = products.filter((product) => activeSelectedIds.has(String(product._id)));
  const allPageSelected = pageProducts.length > 0 && pageProducts.every((product) => activeSelectedIds.has(String(product._id)));

  useEffect(() => {
    if (confirmAction && !confirmDialogRef.current?.open) {
      confirmDialogRef.current?.showModal();
    }
  }, [confirmAction]);

  const selectProduct = (productId, checked) => {
    setSelectedIds((current) => {
      const next = new Set([...current].filter((id) => productIds.has(id)));
      if (checked) next.add(productId);
      else next.delete(productId);
      return next;
    });
  };

  const selectCurrentPage = (checked) => {
    setSelectedIds((current) => {
      const next = new Set([...current].filter((id) => productIds.has(id)));
      pageProducts.forEach((product) => {
        const productId = String(product._id);
        if (checked) next.add(productId);
        else next.delete(productId);
      });
      return next;
    });
  };

  const purchase = async (product, buyNow = false) => {
    const productId = String(product._id);
    const variantId = selectedVariants[productId] || '';
    const variant = product.variants?.find((item) => String(item._id) === variantId);
    if (product.variants?.length && !variant) {
      toast.info('Choose a colour or blouse option before adding this piece to your bag.');
      return;
    }
    if (availableStock(product, variant) < 1) {
      toast.error('This option is currently out of stock.');
      return;
    }

    setBusyProduct(productId);
    try {
      await addItem(product._id, 1, variant?._id, { openDrawer: !buyNow });
      if (buyNow) {
        setDrawerOpen(false);
        navigate('/checkout');
      }
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message || 'This piece could not be added to your bag.');
    } finally {
      setBusyProduct('');
    }
  };

  const removeProduct = async (product) => {
    const productId = String(product._id);
    setBusyProduct(productId);
    try {
      await toggle(product._id);
      setSelectedIds((current) => {
        const next = new Set(current);
        next.delete(productId);
        return next;
      });
    } catch {
      // WishlistProvider reports the API error.
    } finally {
      setBusyProduct('');
    }
  };

  const removeProducts = async (targets) => {
    if (!targets.length || bulkBusy) return;
    setBulkBusy(true);
    let removed = 0;
    let requestError;
    for (const product of targets) {
      try {
        await customerApi.removeFromWishlist(product._id);
        removed += 1;
      } catch (error) {
        requestError = error;
        break;
      }
    }

    if (removed > 0) {
      const removedIds = new Set(targets.slice(0, removed).map((product) => String(product._id)));
      setSelectedIds((current) => new Set([...current].filter((id) => !removedIds.has(id))));
    }
    await refresh();
    setBulkBusy(false);

    if (requestError) {
      toast.error(`${removed} of ${targets.length} pieces were removed. ${normalizeApiError(requestError).message}`);
    } else {
      toast.success(`${removed} ${removed === 1 ? 'piece' : 'pieces'} removed from your wishlist.`);
    }
  };

  const moveSelectedToBag = async () => {
    if (!selectedProducts.length || bulkBusy) return;
    const missingOption = selectedProducts.find((product) => (
      product.variants?.length && !selectedVariants[String(product._id)]
    ));
    if (missingOption) {
      toast.info(`Choose an option for ${missingOption.name} before moving your selection to the bag.`);
      return;
    }
    const unavailable = selectedProducts.find((product) => {
      const variantId = selectedVariants[String(product._id)] || '';
      const variant = product.variants?.find((item) => String(item._id) === variantId);
      return availableStock(product, variant) < 1;
    });
    if (unavailable) {
      toast.info(`${unavailable.name} is currently unavailable. Remove it from your selection to continue.`);
      return;
    }

    setBulkBusy(true);
    let added = 0;
    const removedIds = [];
    const failures = [];
    for (const product of selectedProducts) {
      const productId = String(product._id);
      const variantId = selectedVariants[productId] || '';
      const variant = product.variants?.find((item) => String(item._id) === variantId);
      try {
        await addItem(product._id, 1, variant?._id, { openDrawer: false, notify: false });
        added += 1;
        try {
          await customerApi.removeFromWishlist(product._id);
          removedIds.push(productId);
        } catch (requestError) {
          failures.push({ product, error: requestError });
        }
      } catch (requestError) {
        failures.push({ product, error: requestError });
      }
    }

    if (removedIds.length > 0) {
      setSelectedIds((current) => new Set([...current].filter((id) => !removedIds.includes(id))));
      await refresh();
    }
    if (added > 0) setDrawerOpen(true);
    setBulkBusy(false);

    if (failures.length > 0) {
      const firstFailure = normalizeApiError(failures[0].error).message;
      toast.error(`${added} added to your bag; ${removedIds.length} removed from your wishlist. ${firstFailure}`);
    } else {
      toast.success(`${removedIds.length} ${removedIds.length === 1 ? 'piece' : 'pieces'} moved to your bag.`);
    }
  };

  const confirmRemoval = async () => {
    const targets = confirmAction === 'all' ? products : selectedProducts;
    await removeProducts(targets);
    confirmDialogRef.current?.close();
    setConfirmAction('');
  };

  const from = visibleProducts.length ? (displayedPage - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(displayedPage * PAGE_SIZE, visibleProducts.length);

  const shareWishlist = async () => {
    const items = products.map((product) => {
      const price = Number(product.salePrice ?? product.basePrice ?? 0);
      const productUrl = product.slug
        ? new URL(`/products/${encodeURIComponent(product.slug)}`, window.location.origin).href
        : new URL('/shop', window.location.origin).href;
      return `${product.name} · ${formatPrice(price, product.currency)}\n${productUrl}`;
    });
    const text = `My saved sarees from Nishree Attire\n\n${items.join('\n\n')}`;

    try {
      if (navigator.share) {
        await navigator.share({ title: 'My Nishree wishlist', text });
        return;
      }
      if (!navigator.clipboard?.writeText) {
        throw new Error('Sharing is unavailable in this browser.');
      }
      await navigator.clipboard.writeText(text);
      toast.success('Your wishlist and product links are copied.');
    } catch (shareError) {
      if (shareError?.name !== 'AbortError') {
        toast.error(shareError?.message || 'Your wishlist could not be shared. Please try again.');
      }
    }
  };

  return (
    <div className="page-wrap account-wishlist-page wishlist-page wishlist-v2">
      <nav className="wishlist-v2-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/account">My account</Link><span aria-hidden="true">/</span><span>Wishlist</span>
      </nav>

      <header className="wishlist-v2-page-header account-story-page-header">
        <div>
          <h1 id="wishlist-page-title">
            Your saved pieces
            {!loading && !error && <span className="wishlist-v2-count">{products.length}</span>}
          </h1>
          <p>Sarees you love, kept together for the moment you’re ready.</p>
        </div>
        <div className="wishlist-v2-header-actions">
          {!loading && !error && products.length > 0 && (
            <button type="button" className="wishlist-v2-button is-secondary" onClick={() => void shareWishlist()}>
              <Share2 size={16} aria-hidden="true" /> Share wishlist
            </button>
          )}
          <Link to="/shop" className="wishlist-v2-button is-primary">
            Explore sarees <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </header>

      {loading ? (
        <div className="wishlist-v2-state"><LoadingState label="Gathering your saved pieces…" /></div>
      ) : error ? (
        <div className="wishlist-v2-state"><ErrorState message={error} onRetry={() => void refresh()} /></div>
      ) : products.length === 0 ? (
        <section className="wishlist-v2-empty">
          <span className="wishlist-v2-empty-icon"><Heart size={31} strokeWidth={1.4} aria-hidden="true" /></span>
          <h2>Your collection starts here</h2>
          <p>Save your favourite sarees and find them here whenever you return.</p>
          <Link to="/shop" className="wishlist-v2-button is-primary">Explore collection <ArrowRight size={16} aria-hidden="true" /></Link>
        </section>
      ) : (
        <>
          <section className="wishlist-v2-toolbar" aria-label="Manage your wishlist">
            <div className="wishlist-v2-toolbar-summary">
              <span className="wishlist-v2-toolbar-heart"><Heart size={17} fill="currentColor" aria-hidden="true" /></span>
              <div>
                <strong>{selectedProducts.length ? `${selectedProducts.length} selected` : `${products.length} ${products.length === 1 ? 'piece' : 'pieces'} in your collection`}</strong>
                <span>{selectedProducts.length ? 'Add your selection to the bag or remove it' : 'Select pieces to manage them together'}</span>
              </div>
            </div>
            <div className="wishlist-v2-toolbar-actions">
              <button
                type="button"
                className="wishlist-v2-button is-primary"
                onClick={() => void moveSelectedToBag()}
                disabled={!selectedProducts.length || bulkBusy}
              >
                <ShoppingBag size={16} aria-hidden="true" />
                {bulkBusy ? 'Updating…' : 'Move to bag'}
              </button>
              <button
                type="button"
                className="wishlist-v2-button is-quiet"
                onClick={() => setConfirmAction('selected')}
                disabled={!selectedProducts.length || bulkBusy}
              >
                <Trash2 size={15} aria-hidden="true" /> Remove
              </button>
              <button
                type="button"
                className="wishlist-v2-clear-all"
                onClick={() => setConfirmAction('all')}
                disabled={bulkBusy}
              >
                Clear all
              </button>
            </div>
          </section>

          <div className="wishlist-v2-list-heading">
            <div>
              <h2>Saved for later</h2>
            </div>
            <label className="wishlist-v2-select-page">
              <input
                type="checkbox"
                checked={allPageSelected}
                onChange={(event) => selectCurrentPage(event.target.checked)}
                aria-label="Select all wishlist items on this page"
              />
              <span className="wishlist-v2-checkbox" aria-hidden="true"><Check size={13} /></span>
              Select this page
            </label>
          </div>

          <div className="wishlist-v2-filters">
            <label className="wishlist-v2-search">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => { setSearch(event.target.value); setCurrentPage(1); }}
                placeholder="Search your saved sarees"
                aria-label="Search wishlist"
              />
              {search && <button type="button" onClick={() => { setSearch(''); setCurrentPage(1); }} aria-label="Clear search"><X size={15} /></button>}
            </label>
            <label className="wishlist-v2-filter">
              <span>Availability</span>
              <select value={availability} onChange={(event) => { setAvailability(event.target.value); setCurrentPage(1); }}>
                <option value="all">All pieces</option>
                <option value="available">In stock</option>
                <option value="unavailable">Out of stock</option>
              </select>
            </label>
            <label className="wishlist-v2-filter">
              <span>Sort by</span>
              <select value={sort} onChange={(event) => { setSort(event.target.value); setCurrentPage(1); }}>
                <option value="recent">Recently added</option>
                <option value="name">Name</option>
                <option value="price-low">Price: low to high</option>
                <option value="price-high">Price: high to low</option>
              </select>
            </label>
          </div>

          {pageProducts.length ? (
            <div className="wishlist-v2-products" aria-live="polite">
              {pageProducts.map((product) => {
                const productId = String(product._id);
                const variantId = selectedVariants[productId] || '';
                const variant = product.variants?.find((item) => String(item._id) === variantId);
                return (
                  <ProductCard
                    key={productId}
                    product={product}
                    selected={activeSelectedIds.has(productId)}
                    selectedVariantId={variantId}
                    busy={busyProduct === productId || bulkBusy}
                    cartMatch={cartMatchFor(cart, product._id, variant?._id)}
                    onSelect={selectProduct}
                    onVariantChange={(id, value) => setSelectedVariants((current) => ({ ...current, [id]: value }))}
                    onRemove={removeProduct}
                    onPurchase={purchase}
                  />
                );
              })}
            </div>
          ) : (
            <section className="wishlist-v2-no-results">
              <Search size={24} strokeWidth={1.4} aria-hidden="true" />
              <h3>No saved pieces match these filters</h3>
              <p>Try a different search or availability setting.</p>
              <button type="button" className="wishlist-v2-button is-secondary" onClick={() => { setSearch(''); setAvailability('all'); setCurrentPage(1); }}>
                Clear filters <X size={15} aria-hidden="true" />
              </button>
            </section>
          )}

          <div className="wishlist-v2-pagination">
            <span>Showing {from}–{to} of {visibleProducts.length} {visibleProducts.length === 1 ? 'piece' : 'pieces'}</span>
            {pageCount > 1 && (
              <nav className="wishlist-v2-pages" aria-label="Wishlist pages">
                <button
                  type="button"
                  className="wishlist-v2-page-arrow"
                  onClick={() => setCurrentPage((page) => Math.max(1, Math.min(page, pageCount) - 1))}
                  disabled={displayedPage === 1}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={17} aria-hidden="true" />
                </button>
                {Array.from({ length: pageCount }, (_, index) => index + 1).map((page) => (
                  <button
                    key={page}
                    type="button"
                    className={`wishlist-v2-page-number${page === displayedPage ? ' is-current' : ''}`}
                    onClick={() => setCurrentPage(page)}
                    aria-current={page === displayedPage ? 'page' : undefined}
                    aria-label={`Page ${page}`}
                  >
                    {page}
                  </button>
                ))}
                <button
                  type="button"
                  className="wishlist-v2-page-arrow"
                  onClick={() => setCurrentPage((page) => Math.min(pageCount, Math.min(page, pageCount) + 1))}
                  disabled={displayedPage === pageCount}
                  aria-label="Next page"
                >
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              </nav>
            )}
          </div>
        </>
      )}

      <section className="wishlist-v2-discover">
        <span className="wishlist-v2-discover-flower flower-one" aria-hidden="true"><Leaf size={34} strokeWidth={1} /></span>
        <span className="wishlist-v2-discover-flower flower-two" aria-hidden="true"><Leaf size={25} strokeWidth={1} /></span>
        <div>
          <h2>Discover more beautiful sarees</h2>
          <p>Explore our latest collection and find your perfect match.</p>
        </div>
        <Link to="/shop" className="wishlist-v2-button is-primary">Continue shopping <ArrowRight size={16} aria-hidden="true" /></Link>
      </section>

      <dialog
        ref={confirmDialogRef}
        className="wishlist-v2-confirm"
        aria-labelledby="wishlist-confirm-title"
        onCancel={() => setConfirmAction('')}
        onClose={() => setConfirmAction('')}
      >
        <button className="wishlist-v2-confirm-close" type="button" onClick={() => confirmDialogRef.current?.close()} aria-label="Close dialog">
          <X size={18} aria-hidden="true" />
        </button>
        <span className="wishlist-v2-confirm-icon"><Trash2 size={21} aria-hidden="true" /></span>
        <h2 id="wishlist-confirm-title">{confirmAction === 'all' ? 'Clear your wishlist?' : 'Remove selected pieces?'}</h2>
        <p>
          {confirmAction === 'all'
            ? 'This will remove every saved piece from your wishlist.'
            : `This will remove ${selectedProducts.length} selected ${selectedProducts.length === 1 ? 'piece' : 'pieces'} from your wishlist.`}
          {' '}You can always save them again later.
        </p>
        <div className="wishlist-v2-confirm-actions">
          <button type="button" className="wishlist-v2-button is-secondary" onClick={() => confirmDialogRef.current?.close()} disabled={bulkBusy}>Keep saved</button>
          <button type="button" className="wishlist-v2-button is-danger" onClick={() => void confirmRemoval()} disabled={bulkBusy}>
            {bulkBusy ? 'Removing…' : 'Remove pieces'}
          </button>
        </div>
      </dialog>
    </div>
  );
}
