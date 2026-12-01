import { useCallback, useEffect, useRef, useState } from 'react';
import { Pencil, Plus, RefreshCw, Save, Tags, Trash2, X, Search, Package, Boxes, AlertTriangle, Ban, IndianRupee, Eye, EyeOff, ImagePlus, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '../adminApi';
import { useAdminAuth } from '../useAdminAuth';
import AdminDataTools from '../components/AdminDataTools';
import { formatPrice, productImage } from '../../utils/format';
import './AdminCategories.css';
import './AdminInventory.css';

const slugify = (value) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const MAX_CATEGORY_IMAGE_SIZE = 5 * 1024 * 1024;
const CATEGORY_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const categoryColumns = [
  ['Category', (item) => item.name],
  ['Slug', (item) => item.slug],
  ['Products', (item) => Number(item.productCount || 0)],
  ['Status', (item) => item.isActive ? 'Active' : 'Hidden'],
  ['Description', (item) => item.description || ''],
];

function CategoryArtwork({ src, name, className = '' }) {
  const [failedSource, setFailedSource] = useState('');
  const imageUrl = typeof src === 'string' ? src.trim() : '';
  const artworkClass = `categories-artwork ${className}`.trim();

  if (!imageUrl || failedSource === imageUrl) {
    return <div className={`${artworkClass} is-placeholder`} aria-hidden="true"><Tags size={22} /></div>;
  }

  return <img
    className={artworkClass}
    src={imageUrl}
    alt={`${name || 'Category'} image`}
    loading="lazy"
    decoding="async"
    onError={() => setFailedSource(imageUrl)}
  />;
}

export function AdminCategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const imagePreviewRef = useRef('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [editingCategory, setEditingCategory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const first = await adminApi.categories({ page: 1, limit: 100 });
      const records = [...(first.categories || [])];
      for (let page = 2; page <= (first.pagination?.totalPages || 1); page += 1) {
        const result = await adminApi.categories({ page, limit: 100 });
        records.push(...(result.categories || []));
      }
      setCategories(records);
      setError('');
    } catch (requestError) {
      setCategories([]);
      setError(requestError.response?.data?.message || 'Categories could not be loaded.');
    }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => () => {
    if (imagePreviewRef.current) {
      URL.revokeObjectURL(imagePreviewRef.current);
      imagePreviewRef.current = '';
    }
  }, []);
  const selectCategoryImage = (file) => {
    if (imagePreviewRef.current) URL.revokeObjectURL(imagePreviewRef.current);
    imagePreviewRef.current = file ? URL.createObjectURL(file) : '';
    setImagePreviewUrl(imagePreviewRef.current);
    setImageFile(file);
  };
  const handleImageChange = (event) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!CATEGORY_IMAGE_TYPES.has(file.type)) {
      toast.error('Choose a JPG, PNG or WEBP image.');
      return;
    }
    if (file.size === 0) {
      toast.error('The selected image is empty.');
      return;
    }
    if (file.size > MAX_CATEGORY_IMAGE_SIZE) {
      toast.error('Category images must be 5 MB or smaller.');
      return;
    }
    selectCategoryImage(file);
  };
  const resetForm = () => {
    setEditingCategory(null);
    setName('');
    setDescription('');
    setImageUrl('');
    selectCategoryImage(null);
  };
  const save = async (event) => {
    event.preventDefault(); setBusy(true);
    const category = new FormData();
    category.append('name', name.trim());
    category.append('slug', slugify(name));
    category.append('description', description.trim());
    if (imageFile) category.append('image', imageFile, imageFile.name);
    try {
      let result;
      if (editingCategory) {
        result = await adminApi.updateCategory(editingCategory._id, category);
        toast.success(imageFile ? 'Category and image updated.' : 'Category updated.');
      } else {
        category.append('isActive', 'true');
        category.append('isFeatured', 'false');
        category.append('sortOrder', String(categories.length));
        result = await adminApi.createCategory(category);
        toast.success(imageFile ? 'Category and image created.' : 'Category created.');
      }
      if (result.cleanupWarning) toast.warning(result.cleanupWarning);
      resetForm();
      await load();
    }
    catch (error) { toast.error(error.response?.data?.message || 'The category could not be saved.'); }
    finally { setBusy(false); }
  };
  const edit = (category) => {
    selectCategoryImage(null);
    setEditingCategory(category);
    setName(category.name);
    setDescription(category.description || '');
    setImageUrl(category.image?.url || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const toggle = async (category) => {
    try { await adminApi.updateCategoryStatus(category._id, !category.isActive); toast.success(`${category.name} ${category.isActive ? 'hidden from' : 'shown in'} the storefront.`); await load(); }
    catch (error) { toast.error(error.response?.data?.message || 'The category status could not be updated.'); }
  };
  const remove = async (category) => {
    if (!window.confirm(`Delete "${category.name}"? Categories used by products cannot be deleted.`)) return;
    try {
      const result = await adminApi.deleteCategory(category._id);
      toast.success('Category deleted.');
      if (result.cleanupWarning) toast.warning(result.cleanupWarning);
      await load();
    }
    catch (error) { toast.error(error.response?.data?.message || 'The category could not be deleted.'); }
  };
  const activeCount = categories.filter((category) => category.isActive).length;
  const hiddenCount = categories.length - activeCount;
  const populatedCount = categories.filter((category) => Number(category.productCount || 0) > 0).length;
  const normalizedSearch = search.trim().toLowerCase();
  const visibleCategories = categories.filter((category) => {
    const matchesSearch = `${category.name} ${category.slug} ${category.description || ''}`.toLowerCase().includes(normalizedSearch);
    const matchesStatus = statusFilter === 'all'
      || (statusFilter === 'visible' ? category.isActive : !category.isActive);
    return matchesSearch && matchesStatus;
  });
  const statusFilters = [
    { value: 'all', label: 'All', count: categories.length },
    { value: 'visible', label: 'Visible', count: activeCount },
    { value: 'hidden', label: 'Hidden', count: hiddenCount },
  ];
  const stats = [
    { label: 'Total categories', value: categories.length, detail: 'Storefront collections', Icon: Tags },
    { label: 'Visible', value: activeCount, detail: 'Available to shoppers', Icon: Eye },
    { label: 'Hidden', value: hiddenCount, detail: 'Not shown in the shop', Icon: EyeOff },
    { label: 'With products', value: populatedCount, detail: 'Categories with listings', Icon: Package },
  ];

  return <div className="admin-page admin-categories-page">
    <div className="admin-page-heading categories-page-heading">
      <div>
        <span className="eyebrow">Catalog · Storefront</span>
        <h1>Categories</h1>
        <p>Shape how customers browse your saree collections.</p>
      </div>
      <AdminDataTools filename="nishree-categories" columns={categoryColumns} rows={visibleCategories} disabled={!visibleCategories.length} />
    </div>

    <section className="categories-stats" aria-label="Category summary">
      {stats.map(({ label, value, detail, Icon }) => <article className="categories-stat-card" key={label}>
        <span className="categories-stat-icon"><Icon size={17} aria-hidden="true" /></span>
        <div><span>{label}</span><strong>{loading ? '—' : value.toLocaleString()}</strong><small>{detail}</small></div>
      </article>)}
    </section>

    <section className="categories-editor-card" aria-labelledby="categories-editor-title">
      <div className="categories-section-heading">
        <div>
          <span className="eyebrow">{editingCategory ? 'Update your catalog' : 'Build your storefront'}</span>
          <h2 id="categories-editor-title">{editingCategory ? 'Edit category' : 'Create a category'}</h2>
          <p>Keep collections clear, easy to browse, and true to your catalog.</p>
        </div>
        {editingCategory && <span className="categories-editing-label"><Pencil size={13} /> Editing {editingCategory.name}</span>}
      </div>

      <form className="categories-editor-form" onSubmit={save}>
        <div className="categories-editor-fields">
          <label>
            <span>Category name <span aria-hidden="true">*</span></span>
            <input required value={name} onChange={(event) => setName(event.target.value)} maxLength={100} placeholder="e.g. Kanchipuram silk" autoComplete="off" />
          </label>
          <label className="categories-description-field">
            <span>Description</span>
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} rows={3} placeholder="Describe the collection for your shoppers." />
            <small>{description.length}/1000 characters</small>
          </label>
          <div className="categories-image-upload-field">
            <span className="categories-image-field-label">Category image <span className="categories-optional-label">Optional</span></span>
            <label className="categories-image-upload">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageChange}
                disabled={busy}
                aria-label="Upload category image"
              />
              <span className="categories-upload-icon"><ImagePlus size={17} aria-hidden="true" /></span>
              <span className="categories-upload-copy">
                <strong>{imageFile ? imageFile.name : imageUrl ? 'Current artwork selected' : 'Upload category artwork'}</strong>
                <small>{imageFile
                  ? `${Math.max(1, Math.round(imageFile.size / 1024))} KB selected · JPG, PNG or WEBP`
                  : imageUrl
                    ? 'Current image stays unless you choose a replacement.'
                    : 'JPG, PNG or WEBP · up to 5 MB'}</small>
              </span>
              <span className="categories-upload-action"><Upload size={14} aria-hidden="true" /> Browse</span>
            </label>
            {imageFile && <button className="categories-clear-image" type="button" onClick={() => selectCategoryImage(null)} disabled={busy}>
              <X size={13} aria-hidden="true" /> Remove selected image
            </button>}
          </div>
        </div>

        <aside className="categories-preview-card" aria-label="Category image preview">
          <span className="eyebrow">Storefront preview</span>
          <CategoryArtwork src={imagePreviewUrl || imageUrl} name={name || 'Category'} className="categories-form-artwork" />
          <div className="categories-preview-copy">
            <strong>{name.trim() || 'Your category name'}</strong>
            <small>{description.trim() || 'Your collection description will appear here.'}</small>
          </div>
        </aside>

        <div className="categories-form-actions">
          <button className="admin-button-primary" type="submit" disabled={busy || !name.trim()}>
            {editingCategory ? <Save size={16} /> : <Plus size={16} />}
            {busy ? imageFile ? 'Uploading image…' : 'Saving…' : imageFile ? editingCategory ? 'Upload & save' : 'Upload & create' : editingCategory ? 'Save changes' : 'Create category'}
          </button>
          {editingCategory && <button className="admin-button-secondary" type="button" onClick={resetForm}><X size={15} /> Cancel edit</button>}
        </div>
      </form>
    </section>

    <section className="categories-library-card" aria-labelledby="categories-library-title">
      <div className="categories-library-heading">
        <div>
          <span className="eyebrow">Collection library</span>
          <h2 id="categories-library-title">Your categories</h2>
          <p>Manage visibility, product assignments, and collection artwork.</p>
        </div>
        <button className="admin-button-secondary categories-refresh-button" type="button" onClick={() => void load()} disabled={loading} aria-label="Refresh categories">
          <RefreshCw size={15} aria-hidden="true" /> Refresh
        </button>
      </div>

      <div className="categories-toolbar">
        <label className="categories-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search categories…" aria-label="Search categories" />
        </label>
        <div className="categories-status-filters" role="group" aria-label="Filter categories by visibility">
          {statusFilters.map((filter) => <button
            className={statusFilter === filter.value ? 'is-active' : ''}
            key={filter.value}
            type="button"
            aria-pressed={statusFilter === filter.value}
            onClick={() => setStatusFilter(filter.value)}
          >{filter.label}<span>{loading ? '—' : filter.count.toLocaleString()}</span></button>)}
        </div>
      </div>

      <div className="categories-results-summary" aria-live="polite">
        {loading ? 'Loading categories…' : `Showing ${visibleCategories.length.toLocaleString()} of ${categories.length.toLocaleString()} categories`}
      </div>
      {error && <div className="categories-error" role="alert"><span>{error}</span><button type="button" onClick={() => void load()}>Try again</button></div>}

      {loading ? <div className="categories-loading-grid" role="status" aria-label="Loading categories">
        {Array.from({ length: 6 }, (_, index) => <div className="categories-skeleton-card" key={index}><span /><div><i /><i /><i /></div></div>)}
      </div> : visibleCategories.length ? <div className="categories-grid">
        {visibleCategories.map((category) => <article className="category-card" key={category._id}>
          <div className="category-card-artwork">
            <CategoryArtwork src={category.image?.url} name={category.name} className="categories-card-image" />
            <span className={`categories-status ${category.isActive ? 'is-visible' : 'is-hidden'}`}>
              {category.isActive ? <Eye size={12} aria-hidden="true" /> : <EyeOff size={12} aria-hidden="true" />}
              {category.isActive ? 'Visible' : 'Hidden'}
            </span>
          </div>
          <div className="category-card-content">
            <div className="category-card-title-row">
              <h3>{category.name}</h3>
              <span className="category-product-count"><Package size={13} aria-hidden="true" /> {Number(category.productCount || 0).toLocaleString()}</span>
            </div>
            <p className="category-slug">/{category.slug}</p>
            <p className="category-description">{category.description || 'No description added yet.'}</p>
          </div>
          <div className="category-card-actions">
            <button className="category-action-edit" type="button" onClick={() => edit(category)} aria-label={`Edit ${category.name}`}><Pencil size={14} aria-hidden="true" /><span>Edit</span></button>
            <button type="button" onClick={() => void toggle(category)} aria-label={`${category.isActive ? 'Hide' : 'Show'} ${category.name}`}>
              {category.isActive ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
              <span>{category.isActive ? 'Hide' : 'Show'}</span>
            </button>
            <button className="category-action-delete" type="button" onClick={() => void remove(category)} aria-label={`Delete ${category.name}`}><Trash2 size={14} aria-hidden="true" /><span>Delete</span></button>
          </div>
        </article>)}
      </div> : <div className="categories-empty-state">
        <span><ImagePlus size={20} aria-hidden="true" /></span>
        <h3>{categories.length ? 'No matching categories' : error ? 'Categories are unavailable' : 'No categories yet'}</h3>
        <p>{categories.length ? 'Try another search or visibility filter.' : error ? 'Retry the request to load your storefront categories.' : 'Create your first category to help shoppers explore the collection.'}</p>
        {!categories.length && error && <button className="admin-button-secondary" type="button" onClick={() => void load()}>Retry loading</button>}
      </div>}
    </section>
  </div>;
}

export function AdminInventoryPage() {
  const [items, setItems] = useState([]);
  const [quantities, setQuantities] = useState({});
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);
  const [feedback, setFeedback] = useState({});
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [first, categoryResult] = await Promise.all([
        adminApi.inventory({ page: 1, limit: 100, inventoryType: 'product' }),
        adminApi.categories({ page: 1, limit: 100 }),
      ]);
      const records = [...(first.inventories || [])];
      for (let current = 2; current <= (first.pagination?.totalPages || 1); current += 1) {
        const result = await adminApi.inventory({ page: current, limit: 100, inventoryType: 'product' });
        records.push(...(result.inventories || []));
      }
      const allCategories = [...(categoryResult.categories || [])];
      for (let current = 2; current <= (categoryResult.pagination?.totalPages || 1); current += 1) {
        const result = await adminApi.categories({ page: current, limit: 100 });
        allCategories.push(...(result.categories || []));
      }
      setItems(records);
      setQuantities(Object.fromEntries(records.map((item) => [item._id, String(item.quantity)])));
      setCategories(allCategories);
      setFeedback({});
      setError('');
    } catch (requestError) {
      setItems([]);
      setQuantities({});
      setCategories([]);
      setFeedback({});
      setError(requestError.response?.data?.message || 'Inventory could not be loaded.');
    }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  const saveQuantity = async (item) => {
    const rawValue = String(quantities[item._id] ?? '').trim();
    const raw = Number(rawValue);
    if (!rawValue || !Number.isInteger(raw) || raw < Number(item.reservedQuantity || 0)) {
      setFeedback((current) => ({ ...current, [item._id]: { error: `Enter a whole number of at least ${item.reservedQuantity || 0}.` } }));
      return;
    }
    const wanted = raw;
    const adjustment = wanted - Number(item.quantity || 0);
    if (!adjustment) { setFeedback((current) => ({ ...current, [item._id]: { success: 'Stock is already at this quantity.' } })); return; }
    setSaving(String(item._id));
    setFeedback((current) => ({ ...current, [item._id]: {} }));
    try {
      const result = await adminApi.adjustInventory(item._id, adjustment);
      const updated = result.inventory;
      setItems((current) => current.map((record) => record._id === item._id ? { ...record, ...updated, product: { ...record.product, ...updated.product } } : record));
      setQuantities((current) => ({ ...current, [item._id]: String(updated.quantity) }));
      setFeedback((current) => ({ ...current, [item._id]: { success: 'Stock updated.' } }));
      toast.success('Stock level updated.');
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'Stock could not be updated.';
      setFeedback((current) => ({ ...current, [item._id]: { error: message } }));
      toast.error(message);
    }
    finally { setSaving(''); }
  };
  const inventoryStatus = (item) => {
    const available = Number(item.availableQuantity ?? (item.quantity - item.reservedQuantity));
    if (available <= 0) return 'out';
    if (available > 0 && available < 10) return 'low';
    return 'in';
  };
  const filteredItems = items.filter((item) => {
    const product = item.product || {};
    const matchesSearch = `${product.name || ''} ${product.sku || ''} ${product._id || ''}`.toLowerCase().includes(search.trim().toLowerCase());
    const matchesCategory = !categoryFilter || String(product.category?._id || product.category || '') === categoryFilter;
    const status = inventoryStatus(item);
    return matchesSearch && matchesCategory && (!statusFilter || status === statusFilter);
  });
  const pageSize = 20;
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const visibleItems = filteredItems.slice((page - 1) * pageSize, page * pageSize);
  const totalStock = items.reduce((sum, item) => sum + Number(item.availableQuantity ?? item.quantity - item.reservedQuantity), 0);
  const lowStock = items.filter((item) => inventoryStatus(item) === 'low').length;
  const outOfStock = items.filter((item) => inventoryStatus(item) === 'out').length;
  const stockValue = items.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.product?.basePrice || 0), 0);
  const dirtyItems = items.filter((item) => Number(quantities[item._id]) !== Number(item.quantity));
  const saveAll = async () => {
    setBulkSaving(true);
    let failures = 0;
    for (const item of dirtyItems) {
      const wantedValue = String(quantities[item._id] ?? '').trim();
      const wanted = Number(wantedValue);
      if (!wantedValue || !Number.isInteger(wanted) || wanted < Number(item.reservedQuantity || 0)) {
        failures += 1;
        setFeedback((current) => ({ ...current, [item._id]: { error: `Enter a whole number of at least ${item.reservedQuantity || 0}.` } }));
        continue;
      }
      try {
        const result = await adminApi.adjustInventory(item._id, wanted - Number(item.quantity));
        setItems((current) => current.map((record) => record._id === item._id ? { ...record, ...result.inventory, product: { ...record.product, ...result.inventory.product } } : record));
        setQuantities((current) => ({ ...current, [item._id]: String(result.inventory.quantity) }));
        setFeedback((current) => ({ ...current, [item._id]: { success: 'Stock updated.' } }));
      } catch (requestError) {
        failures += 1;
        setFeedback((current) => ({ ...current, [item._id]: { error: requestError.response?.data?.message || 'Stock could not be updated.' } }));
      }
    }
    setBulkSaving(false);
    if (failures) toast.error(`${failures} stock update${failures === 1 ? '' : 's'} failed. See the affected rows.`);
    else toast.success('Bulk stock updates completed.');
  };
  const inventoryColumns = [
    ['Product', (item) => item.product?.name || 'Product'],
    ['Category', (item) => item.product?.category?.name || 'Uncategorised'],
    ['SKU / Product ID', (item) => item.product?.sku || item.product?._id || item._id],
    ['Available stock', (item) => Number(item.availableQuantity ?? item.quantity - item.reservedQuantity)],
    ['Reserved', (item) => Number(item.reservedQuantity || 0)],
    ['Status', (item) => inventoryStatus(item) === 'in' ? 'In stock' : inventoryStatus(item) === 'low' ? 'Low stock' : 'Out of stock'],
    ['Stock value (INR)', (item) => Number(item.quantity || 0) * Number(item.product?.basePrice || 0)],
    ['Last updated', (item) => item.updatedAt ? new Date(item.updatedAt).toISOString() : ''],
  ];
  return <div className="admin-page admin-inventory-page">
    <header className="inventory-page-heading">
      <div className="inventory-heading-copy">
        <span className="eyebrow"><Boxes size={14} /> Stock operations</span>
        <h1>Inventory</h1>
        <p>Keep every product ready for its next order. Review availability and adjust stock without leaving this view.</p>
        <div className="inventory-heading-meta"><span><i aria-hidden="true" /> Live stock overview</span><span>{items.length} tracked products</span></div>
      </div>
      <div className="inventory-heading-actions">
        <AdminDataTools filename="nishree-inventory" columns={inventoryColumns} rows={filteredItems} disabled={!filteredItems.length} />
        <button className="inventory-refresh-button" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? 'is-spinning' : ''} /> Refresh</button>
      </div>
    </header>

    <section className="inventory-summary" aria-label="Inventory summary">
      <article className="inventory-summary-card">
        <span className="inventory-summary-icon is-products"><Package size={18} /></span>
        <div><small>Tracked products</small><strong>{items.length.toLocaleString('en-IN')}</strong><span>Product-level records</span></div>
      </article>
      <article className="inventory-summary-card">
        <span className="inventory-summary-icon is-available"><Boxes size={18} /></span>
        <div><small>Available units</small><strong>{totalStock.toLocaleString('en-IN')}</strong><span>After reservations</span></div>
      </article>
      <article className="inventory-summary-card">
        <span className="inventory-summary-icon is-low"><AlertTriangle size={18} /></span>
        <div><small>Running low</small><strong>{lowStock.toLocaleString('en-IN')}</strong><span>Fewer than 10 available</span></div>
      </article>
      <article className="inventory-summary-card">
        <span className="inventory-summary-icon is-out"><Ban size={18} /></span>
        <div><small>Out of stock</small><strong>{outOfStock.toLocaleString('en-IN')}</strong><span>No available units</span></div>
      </article>
      <article className="inventory-summary-card inventory-value-card">
        <span className="inventory-summary-icon is-value"><IndianRupee size={18} /></span>
        <div><small>Estimated stock value</small><strong>{formatPrice(stockValue)}</strong><span>Based on product prices</span></div>
      </article>
    </section>

    {(lowStock > 0 || outOfStock > 0) ? <div className="inventory-stock-notice" role="status">
      <span className="inventory-notice-icon"><AlertTriangle size={17} /></span>
      <span><strong>Stock needs a little attention</strong><small>{lowStock > 0 && `${lowStock} product${lowStock === 1 ? '' : 's'} running low`}{lowStock > 0 && outOfStock > 0 ? ' · ' : ''}{outOfStock > 0 && `${outOfStock} currently out of stock`}</small></span>
      <span className="inventory-notice-mark" aria-hidden="true">!</span>
    </div> : <div className="inventory-stock-notice is-clear" role="status">
      <span className="inventory-notice-icon"><Package size={17} /></span>
      <span><strong>Stock is looking healthy</strong><small>There are no low-stock or out-of-stock products right now.</small></span>
    </div>}

    <section className="inventory-workspace" aria-labelledby="inventory-list-title">
      <div className="inventory-workspace-heading">
        <div><span className="eyebrow">Stock ledger</span><h2 id="inventory-list-title">Product availability</h2><p>Search, filter and make precise quantity updates.</p></div>
        <span className="inventory-result-count">{filteredItems.length.toLocaleString('en-IN')} {filteredItems.length === 1 ? 'result' : 'results'}</span>
      </div>

      <div className="inventory-filters">
        <label className="inventory-search-field"><Search size={17} /><span className="sr-only">Search inventory</span><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search product, SKU or ID" /></label>
        <label className="inventory-select-field"><span>Category</span><select value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setPage(1); }}><option value="">All categories</option>{categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}</select></label>
        <label className="inventory-select-field"><span>Availability</span><select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}><option value="">All stock</option><option value="in">In stock</option><option value="low">Low stock</option><option value="out">Out of stock</option></select></label>
        <button className="inventory-save-all" type="button" disabled={!dirtyItems.length || bulkSaving} onClick={() => void saveAll()}><Save size={15} />{bulkSaving ? 'Saving updates…' : `Save all${dirtyItems.length ? ` (${dirtyItems.length})` : ''}`}</button>
      </div>

      {error && <p className="inventory-error" role="alert">{error}</p>}
      {loading ? <div className="inventory-loading" role="status" aria-live="polite"><span className="inventory-loading-mark" /><span>Loading your stock ledger…</span></div> : visibleItems.length ? <>
        <div className="inventory-table-wrap">
          <table className="inventory-table">
            <thead><tr><th scope="col">Product</th><th scope="col">Category</th><th scope="col">Stock position</th><th scope="col">Availability</th><th scope="col">Quick adjustment</th></tr></thead>
            <tbody>{visibleItems.map((item) => {
              const status = inventoryStatus(item);
              const available = Number(item.availableQuantity ?? item.quantity - item.reservedQuantity);
              const message = feedback[item._id];
              const changed = Number(quantities[item._id]) !== Number(item.quantity);
              const statusLabel = status === 'in' ? 'In stock' : status === 'low' ? 'Running low' : 'Out of stock';
              const stockPercent = item.quantity ? Math.max(0, Math.min(100, (available / item.quantity) * 100)) : 0;
              return <tr key={item._id}>
                <td><div className="inventory-product-cell">{productImage(item.product) ? <img src={productImage(item.product)} alt="" loading="lazy" /> : <span className="inventory-product-placeholder" aria-hidden="true"><Package size={16} /></span>}<div><strong>{item.product?.name || 'Product'}</strong><small>{item.product?.sku || item.product?._id || item._id}</small></div></div></td>
                <td><span className="inventory-category-name">{item.product?.category?.name || 'Uncategorised'}</span></td>
                <td><div className="inventory-stock-position"><div><strong>{available.toLocaleString('en-IN')}</strong><span>available of {Number(item.quantity || 0).toLocaleString('en-IN')}</span></div><div className="inventory-stock-track" role="img" aria-label={`${available} available, ${Number(item.reservedQuantity || 0)} reserved`}><span className={status === 'out' ? 'is-out' : status === 'low' ? 'is-low' : ''} style={{ width: `${stockPercent}%` }} /></div><small>{Number(item.reservedQuantity || 0).toLocaleString('en-IN')} reserved</small></div></td>
                <td><span className={`inventory-status is-${status}`}><i aria-hidden="true" />{statusLabel}</span><small className="inventory-updated-date">Updated {item.updatedAt ? new Date(item.updatedAt).toLocaleDateString('en-IN') : '—'}</small></td>
                <td><div className="inventory-quantity-editor"><label className="sr-only" htmlFor={`inventory-quantity-${item._id}`}>Total quantity for {item.product?.name || 'product'}</label><input id={`inventory-quantity-${item._id}`} type="number" min={item.reservedQuantity || 0} step="1" value={quantities[item._id] ?? item.quantity} onChange={(event) => { setQuantities((current) => ({ ...current, [item._id]: event.target.value })); setFeedback((current) => ({ ...current, [item._id]: {} })); }} /><button type="button" disabled={!changed || saving === String(item._id) || bulkSaving} onClick={() => void saveQuantity(item)}>{saving === String(item._id) ? 'Saving…' : <><Save size={14} /><span>Save</span></>}</button>{message?.success && <small className="inventory-feedback is-success">{message.success}</small>}{message?.error && <small className="inventory-feedback is-error" role="alert">{message.error}</small>}</div></td>
              </tr>;
            })}</tbody>
          </table>
        </div>

        <div className="inventory-mobile-list">{visibleItems.map((item) => {
          const status = inventoryStatus(item);
          const available = Number(item.availableQuantity ?? item.quantity - item.reservedQuantity);
          const message = feedback[item._id];
          const changed = Number(quantities[item._id]) !== Number(item.quantity);
          return <article className="inventory-mobile-card" key={item._id}>
            <div className="inventory-mobile-product">{productImage(item.product) ? <img src={productImage(item.product)} alt="" loading="lazy" /> : <span className="inventory-product-placeholder" aria-hidden="true"><Package size={16} /></span>}<div><strong>{item.product?.name || 'Product'}</strong><small>{item.product?.sku || item.product?._id || item._id}</small></div><span className={`inventory-status is-${status}`}><i aria-hidden="true" />{status === 'in' ? 'In stock' : status === 'low' ? 'Running low' : 'Out of stock'}</span></div>
            <div className="inventory-mobile-details"><span>Category<strong>{item.product?.category?.name || 'Uncategorised'}</strong></span><span>Available<strong>{available.toLocaleString('en-IN')} <small>/ {Number(item.quantity || 0).toLocaleString('en-IN')}</small></strong></span><span>Reserved<strong>{Number(item.reservedQuantity || 0).toLocaleString('en-IN')}</strong></span></div>
            <div className="inventory-mobile-update"><label htmlFor={`inventory-mobile-quantity-${item._id}`}>Set total quantity</label><div><input id={`inventory-mobile-quantity-${item._id}`} type="number" min={item.reservedQuantity || 0} step="1" value={quantities[item._id] ?? item.quantity} onChange={(event) => { setQuantities((current) => ({ ...current, [item._id]: event.target.value })); setFeedback((current) => ({ ...current, [item._id]: {} })); }} /><button type="button" disabled={!changed || saving === String(item._id) || bulkSaving} onClick={() => void saveQuantity(item)}>{saving === String(item._id) ? 'Saving…' : <><Save size={14} /> Save</>}</button></div>{message?.success && <small className="inventory-feedback is-success">{message.success}</small>}{message?.error && <small className="inventory-feedback is-error" role="alert">{message.error}</small>}</div>
            <small className="inventory-mobile-date">Last updated {item.updatedAt ? new Date(item.updatedAt).toLocaleDateString('en-IN') : '—'}</small>
          </article>;
        })}</div>

        {totalPages > 1 && <nav className="inventory-pagination" aria-label="Inventory pages"><button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button><span>Page <strong>{page}</strong> of {totalPages}<small>{filteredItems.length} products</small></span><button type="button" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)}>Next</button></nav>}
      </> : <div className="inventory-empty-state"><span className="inventory-empty-icon"><Package size={20} /></span><strong>{items.length ? 'No products match these filters' : 'Your stock ledger is empty'}</strong><p>{items.length ? 'Try another search or choose a different category or availability filter.' : 'New products can be stocked from the product form.'}</p></div>}
    </section>
  </div>;
}

const initialSettings = { storeName: 'Nishree Attire', supportEmail: 'info.nishree@gmail.com', supportPhone: '9344901028', businessAddress: '44/41, Pillaiyar Kovil 1st Street, Mambakkam, Chennai, Tamil Nadu 600127, India.', whatsappNumber: '919344901028', whatsappUrl: 'https://wa.me/919344901028/?text=Hi,%20Can%20you%20send%20details%20about%20your%20products', instagramUrl: 'https://www.instagram.com/nishree_fashions/', facebookUrl: 'https://www.facebook.com/share/19KgfTEgdN/' };

export function AdminStoreSettingsPage() {
  const { admin } = useAdminAuth();
  const [settings, setSettings] = useState(initialSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    adminApi.settings().then((data) => { if (active) setSettings({ ...initialSettings, ...data }); }).catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Store settings could not be loaded.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const setField = (key, value) => setSettings((current) => ({ ...current, [key]: value }));
  const save = async (event) => {
    event.preventDefault(); setSaving(true); setError('');
    try {
      const saved = await adminApi.updateSettings({
        storeName: settings.storeName,
        supportEmail: settings.supportEmail,
        supportPhone: settings.supportPhone,
        businessAddress: settings.businessAddress,
        whatsappNumber: settings.whatsappNumber,
        whatsappUrl: settings.whatsappUrl,
        instagramUrl: settings.instagramUrl,
        facebookUrl: settings.facebookUrl,
      });
      setSettings({ ...initialSettings, ...saved });
      toast.success('Store contact details saved.');
    }
    catch (requestError) { setError(requestError.response?.data?.message || 'Store settings could not be saved.'); }
    finally { setSaving(false); }
  };
  return <div className="admin-page"><div className="admin-page-heading"><div><span className="eyebrow">Brand, contact and social links</span><h1>Store details</h1><p>These details appear on the storefront contact page and footer.</p></div></div>
    {error && <p className="admin-inline-error" role="alert">{error}</p>}
    {loading ? <div className="admin-empty-state">Loading store settings…</div> : <form className="admin-panel admin-settings-form" onSubmit={save}><div className="admin-settings-heading"><h2>Customer-facing details</h2><span>Signed in as {admin?.email}</span></div><div className="admin-form-grid">
      <label>Business name<input value={settings.storeName} onChange={(event) => setField('storeName', event.target.value)} required maxLength={100} /></label>
      <label>Support email<input type="email" value={settings.supportEmail} onChange={(event) => setField('supportEmail', event.target.value)} required maxLength={254} /></label>
      <label>Phone number<input type="tel" value={settings.supportPhone} onChange={(event) => setField('supportPhone', event.target.value)} required maxLength={30} /></label>
      <label>WhatsApp phone (international format)<input type="tel" value={settings.whatsappNumber} onChange={(event) => setField('whatsappNumber', event.target.value)} required maxLength={20} /></label>
      <label className="admin-field-wide">Business address<textarea rows="3" value={settings.businessAddress} onChange={(event) => setField('businessAddress', event.target.value)} required maxLength={500} /></label>
      <label className="admin-field-wide">WhatsApp enquiry URL<input type="url" value={settings.whatsappUrl} onChange={(event) => setField('whatsappUrl', event.target.value)} required maxLength={500} /></label>
      <label>Instagram URL<input type="url" value={settings.instagramUrl} onChange={(event) => setField('instagramUrl', event.target.value)} maxLength={300} /></label>
      <label>Facebook URL<input type="url" value={settings.facebookUrl} onChange={(event) => setField('facebookUrl', event.target.value)} maxLength={300} /></label>
      <div className="admin-field-wide"><button type="submit" className="admin-button-primary" disabled={saving}><Save size={16} /> {saving ? 'Saving…' : 'Save store details'}</button></div>
    </div></form>}
  </div>;
}
