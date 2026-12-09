import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import './ProductFiltersSidebar.css';

const colorSwatches = {
  black: '#292522',
  blue: '#35556F',
  burgundy: '#792A3A',
  cream: '#E8DDCB',
  gold: '#B89555',
  green: '#536B50',
  maroon: '#70283A',
  navy: '#263D59',
  orange: '#B66B3F',
  pink: '#D99AA6',
  purple: '#72567C',
  red: '#A73D3A',
  white: '#F9F6F0',
  yellow: '#D6B95C',
};

function swatchFor(color) {
  const key = color.toLowerCase();
  return colorSwatches[key] || colorSwatches[Object.keys(colorSwatches).find((name) => key.includes(name))] || '#A98B72';
}

function FilterGroup({ title, name, open, onToggle, reduceMotion, children }) {
  const contentId = `shop-filter-${name}`;

  return (
    <section className="shop-filter-group">
      <button
        className="shop-filter-group__toggle"
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => onToggle(name)}
      >
        <span>{title}</span>
        <ChevronDown size={16} aria-hidden="true" className={open ? 'is-open' : ''} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={contentId}
            className="shop-filter-group__content"
            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function Toggle({ checked, label, onChange }) {
  return (
    <label className="shop-filter-switch">
      <span>{label}</span>
      <input type="checkbox" role="switch" aria-checked={checked} checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="shop-filter-switch__track" aria-hidden="true">
        <span />
      </span>
    </label>
  );
}

function PriceRange({ value, onChange, onCommit, priceRange, histogram, currency }) {
  const minimum = Math.floor(Number(priceRange?.minimum) || 0);
  const maximum = Math.ceil(Number(priceRange?.maximum) || 1000);
  const span = Math.max(1, maximum - minimum);
  const step = Math.max(1, Math.round(span / 100));
  const lower = value.minPrice === '' ? minimum : Math.max(minimum, Number(value.minPrice));
  const upper = value.maxPrice === '' ? maximum : Math.min(maximum, Number(value.maxPrice));
  const lowerPercent = ((lower - minimum) / span) * 100;
  const upperPercent = ((upper - minimum) / span) * 100;
  const buckets = Array.isArray(histogram) && histogram.length ? histogram : Array(10).fill(0);
  const largestBucket = Math.max(...buckets, 1);

  return (
    <div className="shop-price-filter">
      <div className="shop-price-histogram" aria-hidden="true">
        {buckets.map((bucket, index) => {
          const bucketStart = minimum + (span * index) / buckets.length;
          const bucketEnd = minimum + (span * (index + 1)) / buckets.length;
          const selected = bucketEnd >= lower && bucketStart <= upper;
          return (
            <span
              className={selected ? 'is-selected' : ''}
              key={index}
              style={{ '--bar-height': `${Math.max(4, (bucket / largestBucket) * 100)}%` }}
            />
          );
        })}
      </div>
      <div className="shop-price-slider" style={{ '--range-start': `${lowerPercent}%`, '--range-end': `${100 - upperPercent}%` }}>
        <span className="shop-price-slider__track" aria-hidden="true" />
        <span className="shop-price-slider__selection" aria-hidden="true" />
        <input
          aria-label="Minimum price"
          aria-valuetext={`${currency}${lower}`}
          className="shop-price-slider__input shop-price-slider__input--lower"
          type="range"
          min={minimum}
          max={maximum}
          step={step}
          value={lower}
          onChange={(event) => onChange({ ...value, minPrice: String(Math.min(Number(event.target.value), upper - step)) })}
          onPointerUp={() => onCommit(value)}
          onKeyUp={() => onCommit(value)}
        />
        <input
          aria-label="Maximum price"
          aria-valuetext={`${currency}${upper}`}
          className="shop-price-slider__input shop-price-slider__input--upper"
          type="range"
          min={minimum}
          max={maximum}
          step={step}
          value={upper}
          onChange={(event) => onChange({ ...value, maxPrice: String(Math.max(Number(event.target.value), lower + step)) })}
          onPointerUp={() => onCommit(value)}
          onKeyUp={() => onCommit(value)}
        />
      </div>
      <div className="shop-price-values">
        <span>{currency}{lower.toLocaleString('en-IN')}</span>
        <span>{currency}{upper.toLocaleString('en-IN')}</span>
      </div>
    </div>
  );
}

export default function ProductFiltersSidebar({
  appliedFilters,
  categories,
  categoryCounts,
  categoryCountError,
  facets,
  facetsError,
  draft,
  onDraftChange,
  onCommit,
  onApply,
  onClear,
  onRemove,
  activeFilterCount,
  resultCount,
  totalCount,
  loading,
  sort,
  onSortChange,
  filtersOpen,
  onToggleFilters,
  lockedCategory,
  currency = '₹',
  children,
}) {
  const reduceMotion = useReducedMotion();
  const [openGroups, setOpenGroups] = useState({
    category: true,
    price: true,
    color: true,
    rating: false,
    attributes: false,
  });
  const setField = (field, value) => {
    const next = { ...draft, [field]: value };
    onDraftChange(next);
    onCommit(next);
  };
  const toggleGroup = (name) => setOpenGroups((current) => ({ ...current, [name]: !current[name] }));
  const activeFilters = [
    appliedFilters.search && { key: 'search', label: `Search: ${appliedFilters.search}` },
    appliedFilters.category && !lockedCategory && {
      key: 'category',
      label: categories.find((category) => category.slug === appliedFilters.category)?.name || 'Category',
    },
    appliedFilters.material && { key: 'material', label: appliedFilters.material },
    appliedFilters.occasion && { key: 'occasion', label: appliedFilters.occasion },
    appliedFilters.color && { key: 'color', label: appliedFilters.color },
    (appliedFilters.minPrice || appliedFilters.maxPrice) && {
      key: 'price',
      label: `${currency}${Number(appliedFilters.minPrice || facets?.priceRange?.minimum || 0).toLocaleString('en-IN')} – ${currency}${Number(appliedFilters.maxPrice || facets?.priceRange?.maximum || 0).toLocaleString('en-IN')}`,
    },
    appliedFilters.minRating && { key: 'minRating', label: `${appliedFilters.minRating}★ & up` },
    appliedFilters.available && { key: 'available', label: appliedFilters.available === 'true' ? 'In stock' : 'Out of stock' },
    appliedFilters.onSale === 'true' && { key: 'onSale', label: 'On sale' },
  ].filter(Boolean);

  return (
    <section className="shop-discovery" aria-label="Product collection">
      <header className="shop-toolbar">
        <p className="results-count" aria-live="polite">
          {loading ? 'Gathering the collection…' : `${resultCount.toLocaleString('en-IN')} ${resultCount === 1 ? 'piece' : 'pieces'}`}
          {!loading && Number.isFinite(totalCount) && totalCount > resultCount && <span> of {totalCount.toLocaleString('en-IN')}</span>}
        </p>
        <div className="toolbar-actions">
          <button
            className="filter-trigger"
            type="button"
            onClick={onToggleFilters}
            aria-expanded={filtersOpen}
            aria-controls="shop-filter-panel"
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            Filters{activeFilterCount > 0 && <span>{activeFilterCount}</span>}
          </button>
          <label className="sort-control">
            <span>Sort by</span>
            <select value={sort} onChange={(event) => onSortChange(event.target.value)}>
              <option value="featured">Featured</option>
              <option value="rating">Top rated</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name-asc">Name A–Z</option>
              <option value="name-desc">Name Z–A</option>
            </select>
          </label>
        </div>
      </header>

      <div className="shop-discovery__layout">
        <aside
          className={`shop-filter-sidebar${filtersOpen ? ' is-open' : ''}`}
          id="shop-filter-panel"
          aria-label="Product filters"
        >
          <form className="shop-filters" aria-label="Product filters" onSubmit={onApply}>
            <div className="filters-top">
              <div>
                <h2>Refine your search</h2>
                {activeFilterCount > 0 && <span className="filters-active-count">{activeFilterCount} active</span>}
              </div>
              <button className="filter-close" type="button" aria-label="Close filters" onClick={onToggleFilters}>
                <X size={17} aria-hidden="true" />
              </button>
            </div>
            {facetsError && <p className="shop-filter-count-error" role="status">{facetsError}</p>}

            <label className="shop-filter-search">
              <span>Search this edit</span>
              <input
                type="search"
                value={draft.search}
                onChange={(event) => onDraftChange({ ...draft, search: event.target.value })}
                placeholder="A colour, a feeling, a name"
              />
            </label>

            {!lockedCategory && categories.length > 0 && (
              <FilterGroup title="Category" name="category" open={openGroups.category} onToggle={toggleGroup} reduceMotion={reduceMotion}>
                <ul className="shop-filter-options">
                  {categories.map((category) => (
                    <li key={category.slug}>
                      <label className="shop-filter-option">
                        <input
                          type="checkbox"
                          checked={draft.category === category.slug}
                          onChange={() => setField('category', draft.category === category.slug ? '' : category.slug)}
                        />
                        <span>{category.name}</span>
                        <small>{categoryCounts[category.slug] ?? Number(category.productCount || 0)}</small>
                      </label>
                    </li>
                  ))}
                </ul>
                {categoryCountError && <p className="shop-filter-count-error" role="status">{categoryCountError}</p>}
              </FilterGroup>
            )}

            <FilterGroup title="Price" name="price" open={openGroups.price} onToggle={toggleGroup} reduceMotion={reduceMotion}>
              <PriceRange
                value={draft}
                onChange={onDraftChange}
                onCommit={onCommit}
                priceRange={facets?.priceRange}
                histogram={facets?.priceHistogram}
                currency={currency}
              />
            </FilterGroup>

            {!!facets?.colors?.length && (
              <FilterGroup title="Colour" name="color" open={openGroups.color} onToggle={toggleGroup} reduceMotion={reduceMotion}>
                <div className="shop-color-options">
                  {facets.colors.map((color) => (
                    <button
                      className={`shop-color-swatch${draft.color === color ? ' is-selected' : ''}`}
                      key={color}
                      type="button"
                      aria-label={color}
                      aria-pressed={draft.color === color}
                      title={color}
                      onClick={() => setField('color', draft.color === color ? '' : color)}
                    >
                      <span style={{ '--swatch-color': swatchFor(color) }} />
                    </button>
                  ))}
                </div>
              </FilterGroup>
            )}

            <FilterGroup title="Rating" name="rating" open={openGroups.rating} onToggle={toggleGroup} reduceMotion={reduceMotion}>
              <fieldset className="shop-rating-options">
                <legend className="sr-only">Minimum customer rating</legend>
                {[
                  { value: '', label: 'Any rating' },
                  { value: '4', label: '4 stars & up' },
                  { value: '4.5', label: '4.5 stars & up' },
                ].map((rating) => (
                  <label className="shop-filter-option" key={rating.value || 'any'}>
                    <input
                      type="radio"
                      name="minimum-rating"
                      value={rating.value}
                      checked={draft.minRating === rating.value}
                      onChange={() => setField('minRating', rating.value)}
                    />
                    <span>{rating.label}</span>
                  </label>
                ))}
              </fieldset>
            </FilterGroup>

            <FilterGroup title="Fabric & occasion" name="attributes" open={openGroups.attributes} onToggle={toggleGroup} reduceMotion={reduceMotion}>
              <label className="shop-filter-select">
                <span>Fabric</span>
                <select value={draft.material} onChange={(event) => setField('material', event.target.value)}>
                  <option value="">All fabrics</option>
                  {(facets?.materials || []).map((material) => <option value={material} key={material}>{material}</option>)}
                </select>
              </label>
              <label className="shop-filter-select">
                <span>Occasion</span>
                <select value={draft.occasion} onChange={(event) => setField('occasion', event.target.value)}>
                  <option value="">All occasions</option>
                  {(facets?.occasions || []).map((occasion) => <option value={occasion} key={occasion}>{occasion}</option>)}
                </select>
              </label>
            </FilterGroup>

            <div className="shop-filter-switches">
              <Toggle
                checked={draft.available === 'true'}
                label="In stock only"
                onChange={(checked) => setField('available', checked ? 'true' : '')}
              />
              <Toggle
                checked={draft.available === 'false'}
                label="Out of stock"
                onChange={(checked) => setField('available', checked ? 'false' : '')}
              />
              <Toggle
                checked={draft.onSale === 'true'}
                label="On sale"
                onChange={(checked) => setField('onSale', checked ? 'true' : '')}
              />
            </div>

            <div className="filter-actions">
              <button className="shop-filter-clear" type="button" onClick={onClear}>Clear all</button>
              <button className="button button-primary" type="submit">Apply filters</button>
            </div>
          </form>
        </aside>

        <div className="shop-filter-results">
          <AnimatePresence initial={false}>
            {activeFilters.length > 0 && (
              <motion.div
                className="shop-active-filters"
                initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={reduceMotion ? undefined : { opacity: 0, height: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.2 }}
              >
                <div className="shop-active-filters__chips">
                  {activeFilters.map((filter) => (
                    <motion.button
                      className="shop-filter-chip"
                      key={filter.key}
                      type="button"
                      aria-label={`Remove ${filter.label} filter`}
                      initial={reduceMotion ? false : { opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={reduceMotion ? undefined : { opacity: 0, scale: 0.92 }}
                      onClick={() => onRemove(filter.key)}
                    >
                      {filter.label}<X size={13} aria-hidden="true" />
                    </motion.button>
                  ))}
                  <button className="shop-filter-clear" type="button" onClick={onClear}>Clear all</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {children}
        </div>
      </div>
    </section>
  );
}
