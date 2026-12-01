import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  Copy,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Tag,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '../adminApi';
import { formatPrice } from '../../utils/format';
import './AdminCouponPage.css';

const currentDateTime = (value) => {
  const date = value ? new Date(value) : new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

const makeDraft = () => ({
  code: '',
  description: '',
  discountType: 'percentage',
  discountValue: '',
  maxDiscount: '',
  minimumOrderValue: '0',
  startsAt: currentDateTime(),
  expiresAt: currentDateTime(Date.now() + 30 * 24 * 60 * 60 * 1000),
  usageLimit: '',
  perUserLimit: '1',
  applicableCategories: [],
  applicableProducts: [],
});

const populatedIds = (values = []) => values.map((value) => String(value?._id || value));

const getCouponStatus = (coupon, now = Date.now()) => {
  if (!coupon.isActive) return 'inactive';
  if (new Date(coupon.expiresAt).getTime() <= now) return 'expired';
  if (new Date(coupon.startsAt).getTime() > now) return 'scheduled';
  if (coupon.usageLimit != null && coupon.usageCount >= coupon.usageLimit) return 'limit reached';
  return 'active';
};

const formatCouponDate = (value) => new Date(value).toLocaleDateString('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const couponFilters = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'expired', label: 'Expired' },
  { value: 'limit reached', label: 'Limit reached' },
];

const CouponMetric = ({ icon: Icon, label, value, note }) => (
  <article className="coupon-metric">
    <span className="coupon-metric-icon"><Icon size={17} aria-hidden="true" /></span>
    <div><small>{label}</small><strong>{value}</strong><span>{note}</span></div>
  </article>
);

function CouponReferencePicker({
  label,
  options,
  query,
  onQueryChange,
  selected,
  onToggle,
  loading,
}) {
  const filteredOptions = options.filter((option) => (
    String(option.name || '').toLowerCase().includes(query.trim().toLowerCase())
  ));

  return (
    <fieldset className="coupon-target-picker">
      <legend>{label}</legend>
      <div className="coupon-target-summary">
        <span>{selected.length ? `${selected.length} selected` : 'No restrictions selected'}</span>
        {query && (
          <button type="button" onClick={() => onQueryChange('')} aria-label={`Clear search in ${label}`}>
            Clear search
          </button>
        )}
      </div>
      <label className="coupon-picker-search">
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={`Find ${label.toLowerCase()}`}
          aria-label={`Search ${label.toLowerCase()}`}
        />
      </label>
      <div className="coupon-target-options" role="group" aria-label={`${label} options`}>
        {loading ? <span className="coupon-target-empty">Loading {label.toLowerCase()}…</span> : filteredOptions.length ? (
          filteredOptions.map((option) => (
            <label className="coupon-target-option" key={option._id}>
              <input
                type="checkbox"
                checked={selected.includes(String(option._id))}
                onChange={() => onToggle(String(option._id))}
              />
              <span>{option.name}</span>
            </label>
          ))
        ) : (
          <span className="coupon-target-empty">
            {query ? 'No matching options.' : `No ${label.toLowerCase()} available.`}
          </span>
        )}
      </div>
      <small className="coupon-target-hint">Leave empty to include all {label.toLowerCase()}.</small>
    </fieldset>
  );
}

export default function AdminCouponPage() {
  const [coupons, setCoupons] = useState([]);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [draft, setDraft] = useState(makeDraft);
  const [editingId, setEditingId] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryQuery, setCategoryQuery] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [referencesLoading, setReferencesLoading] = useState(true);
  const [referencesError, setReferencesError] = useState('');
  const [referenceRetryKey, setReferenceRetryKey] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyCouponId, setBusyCouponId] = useState('');
  const [now] = useState(() => Date.now());
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const activeRequest = ++requestId.current;
    setLoading(true);
    setLoadError('');
    try {
      const result = await adminApi.coupons({ page: 1, limit: 100, search: search.trim() || undefined });
      if (activeRequest === requestId.current) setCoupons(result.coupons || []);
    } catch (error) {
      if (activeRequest === requestId.current) {
        const message = error.response?.data?.message || 'Coupons could not be loaded.';
        setLoadError(message);
        toast.error(message);
      }
    } finally {
      if (activeRequest === requestId.current) setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setReferencesLoading(true);
      setReferencesError('');
      Promise.all([
        adminApi.categories({ page: 1, limit: 100 }),
        adminApi.products({ page: 1, limit: 100 }),
      ]).then(([categoryResult, productResult]) => {
        if (!active) return;
        setCategories(categoryResult.categories || []);
        setProducts(productResult.products || []);
      }).catch((error) => {
        if (!active) return;
        const message = error.response?.data?.message || 'Coupon restrictions could not be loaded.';
        setReferencesError(message);
        toast.error(message);
      }).finally(() => {
        if (active) setReferencesLoading(false);
      });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [referenceRetryKey]);

  const updateDraft = (key, value) => setDraft((current) => ({ ...current, [key]: value }));
  const resetForm = () => {
    setDraft(makeDraft());
    setEditingId('');
    setCategoryQuery('');
    setProductQuery('');
  };
  const toggleReference = (key, id) => {
    const selected = new Set(draft[key]);
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    updateDraft(key, [...selected]);
  };

  const edit = (coupon) => {
    setDraft({
      code: coupon.code || '',
      description: coupon.description || '',
      discountType: coupon.discountType,
      discountValue: String(coupon.discountValue),
      maxDiscount: coupon.maxDiscount == null ? '' : String(coupon.maxDiscount),
      minimumOrderValue: String(coupon.minimumOrderValue || 0),
      startsAt: currentDateTime(coupon.startsAt),
      expiresAt: currentDateTime(coupon.expiresAt),
      usageLimit: coupon.usageLimit == null ? '' : String(coupon.usageLimit),
      perUserLimit: String(coupon.perUserLimit || 1),
      applicableCategories: populatedIds(coupon.applicableCategories),
      applicableProducts: populatedIds(coupon.applicableProducts),
    });
    setEditingId(coupon._id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    const payload = {
      code: draft.code.trim().toUpperCase(),
      description: draft.description.trim(),
      discountType: draft.discountType,
      discountValue: Number(draft.discountValue),
      maxDiscount: draft.discountType === 'percentage' && draft.maxDiscount !== '' ? Number(draft.maxDiscount) : null,
      minimumOrderValue: Number(draft.minimumOrderValue || 0),
      startsAt: new Date(draft.startsAt).toISOString(),
      expiresAt: new Date(draft.expiresAt).toISOString(),
      usageLimit: draft.usageLimit === '' ? null : Number(draft.usageLimit),
      perUserLimit: Number(draft.perUserLimit),
      applicableCategories: draft.applicableCategories,
      applicableProducts: draft.applicableProducts,
    };
    try {
      if (editingId) {
        await adminApi.updateCoupon(editingId, payload);
        toast.success('Coupon updated.');
      } else {
        await adminApi.createCoupon(payload);
        toast.success('Coupon created.');
      }
      resetForm();
      await load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'The coupon could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (coupon) => {
    setBusyCouponId(coupon._id);
    try {
      await adminApi.updateCouponStatus(coupon._id, !coupon.isActive);
      toast.success(`Coupon ${coupon.isActive ? 'deactivated' : 'activated'}.`);
      await load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Coupon status could not be changed.');
    } finally {
      setBusyCouponId('');
    }
  };

  const remove = async (coupon) => {
    if (!window.confirm(`Delete coupon ${coupon.code}? Used coupons cannot be removed.`)) return;
    setBusyCouponId(coupon._id);
    try {
      await adminApi.deleteCoupon(coupon._id);
      toast.success('Coupon deleted.');
      await load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Coupon could not be deleted.');
    } finally {
      setBusyCouponId('');
    }
  };

  const copyCode = async (code) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable.');
      await navigator.clipboard.writeText(code);
      toast.success('Coupon code copied.');
    } catch {
      toast.error('Coupon code could not be copied.');
    }
  };

  const activeCount = coupons.filter((coupon) => getCouponStatus(coupon, now) === 'active').length;
  const scheduledCount = coupons.filter((coupon) => getCouponStatus(coupon, now) === 'scheduled').length;
  const totalUses = coupons.reduce((total, coupon) => total + (coupon.usageCount || 0), 0);
  const couponCounts = coupons.reduce((counts, coupon) => {
    const status = getCouponStatus(coupon, now);
    counts.all += 1;
    counts[status] += 1;
    return counts;
  }, { all: 0, active: 0, scheduled: 0, inactive: 0, expired: 0, 'limit reached': 0 });
  const visibleCoupons = statusFilter === 'all'
    ? coupons
    : coupons.filter((coupon) => getCouponStatus(coupon, now) === statusFilter);
  const discountPreview = draft.discountValue
    ? draft.discountType === 'percentage'
      ? `${Number(draft.discountValue)}% OFF`
      : `${formatPrice(Number(draft.discountValue))} OFF`
    : 'Your offer';
  const restrictionCount = draft.applicableCategories.length + draft.applicableProducts.length;

  return (
    <div className="admin-page admin-coupon-page">
      <header className="admin-page-heading coupon-page-heading">
        <div>
          <span className="eyebrow">Offers &amp; promotions</span>
          <h1>Coupons that convert</h1>
          <p>Build checkout-ready offers, set clear limits, and control exactly what each code applies to.</p>
        </div>
        <div className="coupon-heading-actions">
          <a className="coupon-heading-create" href="#coupon-builder"><Plus size={15} aria-hidden="true" /> Create coupon</a>
          <div className="coupon-heading-seal" aria-hidden="true">
            <Tag size={25} />
            <span>GOOD<br />THINGS<br />INSIDE</span>
          </div>
        </div>
      </header>

      <section className="coupon-metrics" aria-label="Coupon summary">
        <CouponMetric icon={Tag} label="Matching coupons" value={coupons.length} note="In this search" />
        <CouponMetric icon={TrendingUp} label="Active now" value={activeCount} note="Eligible today" />
        <CouponMetric icon={CalendarDays} label="Scheduled" value={scheduledCount} note="Starting later" />
        <CouponMetric icon={Users} label="Uses recorded" value={totalUses} note="Across these results" />
      </section>

      <form className="admin-panel admin-coupon-form" id="coupon-builder" onSubmit={save}>
        <div className="coupon-form-heading">
          <div>
            <span className="eyebrow">{editingId ? 'Update your offer' : 'Make an offer'}</span>
            <h2><Tag size={19} aria-hidden="true" /> {editingId ? 'Edit coupon' : 'Create a coupon'}</h2>
            <p>Configure the discount, validity, and products it can be used on.</p>
          </div>
          <span className="coupon-form-mode">{editingId ? 'EDITING' : 'NEW OFFER'}</span>
        </div>

        <div className="coupon-builder-layout">
          <div className="coupon-builder-fields">
            <section className="coupon-form-section" aria-labelledby="coupon-offer-setup">
              <div className="coupon-section-title">
                <span>01</span>
                <div><h3 id="coupon-offer-setup">Offer details</h3><p>Give customers a memorable code and an easy-to-understand benefit.</p></div>
              </div>
              <div className="coupon-fields-grid">
                <label className="coupon-field">
                  Coupon code
                  <input value={draft.code} onChange={(event) => updateDraft('code', event.target.value)} minLength={3} maxLength={50} pattern="[A-Za-z0-9][A-Za-z0-9_\-]*" placeholder="e.g. FESTIVE25" required />
                  <small>Letters, numbers, hyphens, and underscores.</small>
                </label>
                <label className="coupon-field">
                  Discount type
                  <select value={draft.discountType} onChange={(event) => updateDraft('discountType', event.target.value)}>
                    <option value="percentage">Percentage discount</option>
                    <option value="fixed">Fixed amount (INR)</option>
                  </select>
                </label>
                <label className="coupon-field">
                  Discount value
                  <span className="coupon-input-with-unit">
                    <input type="number" min="0.01" max={draft.discountType === 'percentage' ? 100 : undefined} step="0.01" value={draft.discountValue} onChange={(event) => updateDraft('discountValue', event.target.value)} placeholder="25" required />
                    <span>{draft.discountType === 'percentage' ? '%' : 'INR'}</span>
                  </span>
                  <small>{draft.discountType === 'percentage' ? 'Between 0.01% and 100%.' : 'The amount to take off the order.'}</small>
                </label>
                <label className="coupon-field">
                  Description <span className="coupon-optional">Optional</span>
                  <textarea value={draft.description} onChange={(event) => updateDraft('description', event.target.value)} maxLength={500} placeholder="A short note about this offer" rows={3} />
                  <small>{draft.description.length}/500 characters</small>
                </label>
                <label className={`coupon-field ${draft.discountType !== 'percentage' ? 'coupon-field-disabled' : ''}`}>
                  Maximum discount <span className="coupon-optional">Optional</span>
                  <span className="coupon-input-with-unit">
                    <input type="number" min="0.01" step="0.01" value={draft.maxDiscount} onChange={(event) => updateDraft('maxDiscount', event.target.value)} placeholder="No cap" disabled={draft.discountType !== 'percentage'} />
                    <span>INR</span>
                  </span>
                  <small>Caps the savings for percentage offers.</small>
                </label>
                <label className="coupon-field">
                  Minimum order value
                  <span className="coupon-input-with-unit">
                    <input type="number" min="0" step="0.01" value={draft.minimumOrderValue} onChange={(event) => updateDraft('minimumOrderValue', event.target.value)} required />
                    <span>INR</span>
                  </span>
                  <small>Set to zero to remove the minimum.</small>
                </label>
              </div>
            </section>

            <section className="coupon-form-section" aria-labelledby="coupon-availability">
              <div className="coupon-section-title">
                <span>02</span>
                <div><h3 id="coupon-availability">Validity &amp; usage</h3><p>Set when the code works and how often it can be redeemed.</p></div>
              </div>
              <div className="coupon-fields-grid">
                <label className="coupon-field">
                  Starts at
                  <input type="datetime-local" value={draft.startsAt} onChange={(event) => updateDraft('startsAt', event.target.value)} required />
                </label>
                <label className="coupon-field">
                  Expires at
                  <input type="datetime-local" value={draft.expiresAt} min={draft.startsAt} onChange={(event) => updateDraft('expiresAt', event.target.value)} required />
                  <small>Must be later than the start time.</small>
                </label>
                <label className="coupon-field">
                  Total usage limit <span className="coupon-optional">Optional</span>
                  <input type="number" min="1" step="1" value={draft.usageLimit} onChange={(event) => updateDraft('usageLimit', event.target.value)} placeholder="Unlimited" />
                  <small>Leave blank for unlimited total uses.</small>
                </label>
                <label className="coupon-field">
                  Uses per customer
                  <input type="number" min="1" step="1" value={draft.perUserLimit} onChange={(event) => updateDraft('perUserLimit', event.target.value)} required />
                </label>
              </div>
            </section>

            <section className="coupon-form-section" aria-labelledby="coupon-eligibility">
              <div className="coupon-section-title">
                <span>03</span>
                <div><h3 id="coupon-eligibility">Where it applies</h3><p>Choose categories or individual products. Keep both empty to include everything.</p></div>
              </div>
              {referencesError && (
                <div className="coupon-reference-error" role="alert">
                  <p>{referencesError} Refresh the category and product options before saving to avoid applying the coupon too broadly.</p>
                  <button type="button" onClick={() => setReferenceRetryKey((current) => current + 1)}>
                    <RefreshCw size={13} /> Retry
                  </button>
                </div>
              )}
              <div className="coupon-target-grid">
                <CouponReferencePicker
                  label="Categories"
                  options={categories}
                  query={categoryQuery}
                  onQueryChange={setCategoryQuery}
                  selected={draft.applicableCategories}
                  onToggle={(id) => toggleReference('applicableCategories', id)}
                  loading={referencesLoading}
                />
                <CouponReferencePicker
                  label="Products"
                  options={products}
                  query={productQuery}
                  onQueryChange={setProductQuery}
                  selected={draft.applicableProducts}
                  onToggle={(id) => toggleReference('applicableProducts', id)}
                  loading={referencesLoading}
                />
              </div>
            </section>

            <div className="coupon-form-actions">
              <span>{restrictionCount ? `${restrictionCount} eligibility restriction${restrictionCount === 1 ? '' : 's'} selected` : 'Applies to all products and categories'}</span>
              <div>
                {editingId && <button className="admin-button-secondary" type="button" onClick={resetForm}><X size={15} /> Cancel</button>}
                <button className="admin-button-primary" type="submit" disabled={saving || referencesLoading || Boolean(referencesError)}>
                  <Save size={15} /> {saving ? 'Saving…' : referencesLoading ? 'Loading options…' : referencesError ? 'Retry options to continue' : editingId ? 'Save changes' : 'Create coupon'}
                </button>
              </div>
            </div>
          </div>

          <aside className="coupon-preview-panel" aria-label="Coupon preview">
            <div className="coupon-preview-heading"><span>LIVE PREVIEW</span><span className="coupon-preview-dot" /></div>
            <div className="coupon-ticket">
              <div className="coupon-ticket-top">
                <span className="coupon-ticket-icon"><Tag size={19} aria-hidden="true" /></span>
                <span className="coupon-ticket-label">A little something for you</span>
              </div>
              <strong className="coupon-ticket-offer">{discountPreview}</strong>
              <div className="coupon-ticket-code">
                <span>{draft.code.trim() ? draft.code.trim().toUpperCase() : 'YOURCODE'}</span>
                <small>DISCOUNT CODE</small>
              </div>
              <p>{draft.description.trim() || 'Your offer description will appear here.'}</p>
              <div className="coupon-ticket-divider" />
              <dl className="coupon-ticket-terms">
                <div><dt>Minimum order</dt><dd>{formatPrice(Number(draft.minimumOrderValue) || 0)}</dd></div>
                <div><dt>Valid until</dt><dd>{draft.expiresAt ? formatCouponDate(draft.expiresAt) : 'Not set'}</dd></div>
                {draft.discountType === 'percentage' && draft.maxDiscount && (
                  <div><dt>Maximum savings</dt><dd>{formatPrice(Number(draft.maxDiscount))}</dd></div>
                )}
              </dl>
            </div>
            <p className="coupon-preview-footnote">
              {restrictionCount ? `Limited to ${restrictionCount} selected ${restrictionCount === 1 ? 'category or product' : 'categories and products'}.` : 'Available across all products and categories.'}
              {' '}Final eligibility is checked at checkout.
            </p>
          </aside>
        </div>
      </form>

      <section className="admin-panel coupon-list-panel">
        <div className="coupon-list-heading">
          <div>
            <span className="eyebrow">Your promotions</span>
            <h2>Coupon library</h2>
            <p>Search codes, check performance, and manage availability.</p>
          </div>
          <button className="admin-button-secondary" type="button" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'coupon-refresh-spinning' : ''} /> Refresh
          </button>
        </div>

        <div className="coupon-list-toolbar">
          <label className="coupon-search">
            <Search size={16} aria-hidden="true" />
            <input type="search" value={search} maxLength={50} onChange={(event) => setSearch(event.target.value)} placeholder="Search by coupon code" aria-label="Search coupon codes" />
            {search && <button type="button" onClick={() => setSearch('')} aria-label="Clear coupon search"><X size={15} /></button>}
          </label>
          <span>{coupons.length} matching {coupons.length === 1 ? 'code' : 'codes'} · up to 100</span>
        </div>

        <div className="coupon-status-filters" role="group" aria-label="Filter coupons by status">
          {couponFilters.map((filter) => (
            <button
              type="button"
              key={filter.value}
              className={statusFilter === filter.value ? 'is-selected' : ''}
              aria-pressed={statusFilter === filter.value}
              onClick={() => setStatusFilter(filter.value)}
            >
              {filter.label}<span>{couponCounts[filter.value]}</span>
            </button>
          ))}
        </div>

        {loading ? (
          <div className="coupon-card-list" aria-label="Loading coupons">
            {[0, 1, 2].map((item) => <div className="coupon-card-skeleton" key={item} />)}
          </div>
        ) : loadError ? (
          <div className="coupon-list-error" role="alert">
            <p>{loadError}</p>
            <button className="admin-button-secondary" type="button" onClick={() => void load()}><RefreshCw size={14} /> Try again</button>
          </div>
        ) : visibleCoupons.length ? (
          <div className="coupon-card-list">
            {visibleCoupons.map((coupon) => {
              const status = getCouponStatus(coupon, now);
              const usageCount = coupon.usageCount || 0;
              const usageLimit = coupon.usageLimit;
              const usagePercent = usageLimit ? Math.min((usageCount / usageLimit) * 100, 100) : 0;
              const applicableNames = [
                ...(coupon.applicableCategories || []).map((category) => category?.name || 'Category'),
                ...(coupon.applicableProducts || []).map((product) => product?.name || 'Product'),
              ];
              const offer = coupon.discountType === 'percentage'
                ? `${coupon.discountValue}% OFF`
                : `${formatPrice(coupon.discountValue)} OFF`;
              const isBusy = busyCouponId === coupon._id;

              return (
                <article className="coupon-card" key={coupon._id}>
                  <div className="coupon-card-main">
                    <div className="coupon-card-topline">
                      <div className="coupon-card-code">
                        <span>DISCOUNT CODE</span>
                        <strong>{coupon.code}</strong>
                      </div>
                      <span className={`coupon-status coupon-status-${status.replace(' ', '-')}`}>{status}</span>
                    </div>
                    {coupon.description && <p className="coupon-card-description">{coupon.description}</p>}
                    <div className="coupon-card-offer">
                      <strong>{offer}</strong>
                      {coupon.discountType === 'percentage' && coupon.maxDiscount != null && <span>Up to {formatPrice(coupon.maxDiscount)} off</span>}
                    </div>
                    <div className="coupon-card-facts">
                      <div><span>Minimum order</span><strong>{formatPrice(coupon.minimumOrderValue || 0)}</strong></div>
                      <div><span>Valid dates</span><strong>{formatCouponDate(coupon.startsAt)} – {formatCouponDate(coupon.expiresAt)}</strong></div>
                      <div><span>Per customer</span><strong>{coupon.perUserLimit} {coupon.perUserLimit === 1 ? 'use' : 'uses'}</strong></div>
                    </div>
                    <div className="coupon-usage">
                      <div className="coupon-usage-copy">
                        <span>{usageCount} {usageCount === 1 ? 'use' : 'uses'} recorded</span>
                        <strong>{usageLimit ? `${usageCount} / ${usageLimit}` : 'Unlimited'}</strong>
                      </div>
                      {usageLimit != null && <div className="coupon-usage-track" role="progressbar" aria-label={`${coupon.code} usage`} aria-valuemin="0" aria-valuemax={usageLimit} aria-valuenow={Math.min(usageCount, usageLimit)}><span style={{ width: `${usagePercent}%` }} /></div>}
                    </div>
                    <div className="coupon-card-restrictions">
                      <span>Applies to</span>
                      <p>{applicableNames.length ? `${applicableNames.slice(0, 2).join(', ')}${applicableNames.length > 2 ? ` +${applicableNames.length - 2} more` : ''}` : 'All products and categories'}</p>
                    </div>
                  </div>
                  <div className="coupon-card-actions">
                    <button className="coupon-copy-button" type="button" onClick={() => void copyCode(coupon.code)} aria-label={`Copy ${coupon.code} code`}><Copy size={14} /> Copy code</button>
                    <button type="button" onClick={() => edit(coupon)} aria-label={`Edit ${coupon.code}`}><Pencil size={14} /> Edit</button>
                    <button type="button" onClick={() => void toggleStatus(coupon)} disabled={isBusy} aria-label={`${coupon.isActive ? 'Pause' : 'Activate'} ${coupon.code}`}>
                      {coupon.isActive ? 'Pause' : 'Activate'}
                    </button>
                    <button type="button" onClick={() => void remove(coupon)} disabled={isBusy || usageCount > 0} title={usageCount > 0 ? 'Coupons with recorded uses cannot be deleted.' : undefined} aria-label={`Delete ${coupon.code}`}>
                      <Trash2 size={14} /><span className="coupon-delete-label">Delete</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="coupon-empty-state">
            <span><Tag size={19} aria-hidden="true" /></span>
            <h3>{search || statusFilter !== 'all' ? 'No matching coupons' : 'Your coupon library is ready'}</h3>
            <p>{search || statusFilter !== 'all' ? 'Try another status or clear your search to see more offers.' : 'Create your first offer above and it will appear here.'}</p>
          </div>
        )}
      </section>
    </div>
  );
}
