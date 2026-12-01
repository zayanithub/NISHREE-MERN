import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock3, Package, Search, SlidersHorizontal, Truck, X } from 'lucide-react';
import { customerApi } from '../api/customerApi';
import { normalizeApiError } from '../api/client';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import ResponsiveImage from '../components/ResponsiveImage';
import { formatDate, formatPrice } from '../utils/format';
import './OrderManagement.css';

const readable = (value = '') => String(value).replaceAll('_', ' ');
const titleCase = (value = '') => readable(value).replace(/\b\w/g, (letter) => letter.toUpperCase());
const statusClass = (value = '') => `status-${String(value).toLowerCase().replaceAll('_', '-')}`;

const paymentTone = (value = '') => {
  const status = String(value).toLowerCase().replaceAll('_', ' ');
  if (status.includes('refund')) return 'account-status-payment-refunded';
  if (['paid', 'success', 'successful', 'complete', 'completed'].some((part) => status.includes(part))) return 'account-status-payment-success';
  if (status.includes('authoriz')) return 'account-status-delivery-shipped';
  if (['fail', 'declin', 'cancel'].some((part) => status.includes(part))) return 'account-status-payment-failed';
  return 'account-status-payment-pending';
};

const paymentLabel = (value = '') => titleCase(value || 'pending');

const deliveryTone = (value = '') => {
  const status = String(value).toLowerCase().replaceAll('_', ' ');
  if (['cancel', 'fail', 'reject'].some((part) => status.includes(part))) return 'account-status-delivery-error';
  if (['deliver', 'complete'].some((part) => status.includes(part))) return 'account-status-delivery-success';
  if (['ship', 'transit', 'out for delivery'].some((part) => status.includes(part))) return 'account-status-delivery-shipped';
  if (status.includes('process') || status.includes('confirm') || status.includes('return')) return 'account-status-delivery-processing';
  return 'account-status-delivery-pending';
};

const deliveryLabel = (order) => {
  const status = order.shipmentStatus || order.orderStatus || 'pending';
  return status === 'pending_payment' ? 'Awaiting payment' : titleCase(status);
};

const filterOptions = [
  { key: 'all', label: 'All orders' },
  { key: 'pending', label: 'Pending' },
  { key: 'processing', label: 'Processing' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'returned', label: 'Returned' },
  { key: 'payment_failed', label: 'Payment failed' },
];

const sortOptions = [
  { value: 'latest', label: 'Latest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'price_low', label: 'Price: low to high' },
  { value: 'price_high', label: 'Price: high to low' },
];

const getPageItems = (currentPage, totalPages) => {
  if (totalPages <= 5) return Array.from({ length: totalPages }, (_, index) => index + 1);
  const pages = new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
  return [...pages].filter((page) => page >= 1 && page <= totalPages).sort((a, b) => a - b);
};

const getDateRange = (dateFrom, dateTo) => {
  const range = {};
  if (dateFrom) range.from = new Date(`${dateFrom}T00:00:00`).toISOString();
  if (dateTo) {
    const end = new Date(`${dateTo}T00:00:00`);
    end.setDate(end.getDate() + 1);
    range.to = end.toISOString();
  }
  return range;
};

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sort, setSort] = useState('latest');
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');
  const [summaryReloadVersion, setSummaryReloadVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadVersion, setReloadVersion] = useState(0);

  const dateRangeError = Boolean(dateFrom && dateTo && dateFrom > dateTo);
  const hasFilters = Boolean(search.trim() || filter !== 'all' || dateFrom || dateTo || sort !== 'latest');

  useEffect(() => {
    let active = true;
    customerApi.orderSummary()
      .then((result) => {
        if (active) {
          setSummary(result || null);
          setSummaryError('');
        }
      })
      .catch((requestError) => {
        if (active) setSummaryError(normalizeApiError(requestError).message);
      })
      .finally(() => {
        if (active) setSummaryLoading(false);
      });
    return () => { active = false; };
  }, [summaryReloadVersion]);

  useEffect(() => {
    const debounce = window.setTimeout(() => setSearchQuery(search.trim()), 250);
    return () => window.clearTimeout(debounce);
  }, [search]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      if (dateRangeError) {
        setOrders([]);
        setPagination(null);
        setError('');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');
      try {
        const result = await customerApi.orders({
          page,
          limit: 12,
          status: filter === 'all' ? undefined : filter,
          search: searchQuery || undefined,
          sort,
          ...getDateRange(dateFrom, dateTo),
        });
        if (!active) return;
        setOrders(result.orders || []);
        setPagination(result.pagination || null);
      } catch (requestError) {
        if (active) {
          setOrders([]);
          setPagination(null);
          setError(normalizeApiError(requestError).message);
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [dateFrom, dateRangeError, dateTo, filter, page, reloadVersion, searchQuery, sort]);

  const clearFilters = () => {
    setPage(1);
    setSearch('');
    setSearchQuery('');
    setFilter('all');
    setDateFrom('');
    setDateTo('');
    setSort('latest');
  };

  const retrySummary = () => {
    setSummaryError('');
    setSummaryLoading(true);
    setSummaryReloadVersion((version) => version + 1);
  };

  const updateFilter = (nextFilter) => {
    setPage(1);
    setFilter(nextFilter);
  };

  const updateDateFrom = (value) => {
    setPage(1);
    setDateFrom(value);
  };

  const updateDateTo = (value) => {
    setPage(1);
    setDateTo(value);
  };

  const resultTotal = pagination?.total || 0;
  const firstResult = resultTotal ? (page - 1) * (pagination?.limit || 12) + 1 : 0;
  const lastResult = Math.min(page * (pagination?.limit || 12), resultTotal);
  const pageItems = getPageItems(page, pagination?.totalPages || 0);
  const noOrders = !loading && !error && !hasFilters && resultTotal === 0;

  return (
    <div className="page-wrap orders-page luxury-orders-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/account">My account</Link><span aria-hidden="true">/</span><span aria-current="page">Orders</span>
      </nav>

      <header className="orders-page-header">
        <div>
          <span className="eyebrow">YOUR NISHREE STORY</span>
          <h1>Your Orders</h1>
          <p>Track, manage, and revisit your purchases.</p>
        </div>
        <Link to="/shop" className="text-link">Discover the collection <ArrowRight size={16} aria-hidden="true" /></Link>
      </header>

      <section className="orders-summary-grid" aria-label="Order summary">
        <article className="orders-summary-card">
          <span className="orders-summary-icon"><Package size={20} aria-hidden="true" /></span>
          <strong>{summaryLoading ? '—' : summary?.total ?? '—'}</strong>
          <span>Total orders</span>
        </article>
        <article className="orders-summary-card">
          <span className="orders-summary-icon"><Clock3 size={20} aria-hidden="true" /></span>
          <strong>{summaryLoading ? '—' : summary?.active ?? '—'}</strong>
          <span>Active orders</span>
        </article>
        <article className="orders-summary-card">
          <span className="orders-summary-icon"><CheckCircle2 size={20} aria-hidden="true" /></span>
          <strong>{summaryLoading ? '—' : summary?.delivered ?? '—'}</strong>
          <span>Delivered orders</span>
        </article>
      </section>
      {summaryError && <p className="orders-summary-error" role="status">Order totals could not be refreshed. {summaryError} <button type="button" onClick={retrySummary}>Retry</button></p>}

      <section className="orders-controls" aria-label="Search and filter orders">
        <div className="orders-toolbar">
          <label className="orders-search">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              maxLength={100}
              value={search}
              onChange={(event) => { setPage(1); setSearch(event.target.value); }}
              placeholder="Search order ID, product name, or SKU"
              aria-label="Search orders by order ID, product name, or SKU"
            />
          </label>
          <label className="orders-sort-control">
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span className="sr-only">Sort orders</span>
            <select value={sort} onChange={(event) => { setPage(1); setSort(event.target.value); }}>
              {sortOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
            </select>
          </label>
        </div>

        <div className="orders-date-controls">
          <label>From <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => updateDateFrom(event.target.value)} /></label>
          <label>To <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => updateDateTo(event.target.value)} /></label>
          <span className="orders-result-count" aria-live="polite">
            {resultTotal ? `Showing ${firstResult}–${lastResult} of ${resultTotal} orders` : '0 orders'}
          </span>
          {hasFilters && <button className="orders-clear-filters" type="button" onClick={clearFilters}><X size={14} /> Clear filters</button>}
        </div>
        {dateRangeError && <p className="orders-filter-error" role="alert">The start date must be on or before the end date.</p>}
      </section>

      <div className="order-filter-tabs" role="group" aria-label="Filter orders by status">
        {filterOptions.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={filter === option.key}
            className={filter === option.key ? 'is-active' : ''}
            onClick={() => updateFilter(option.key)}
          >
            {option.label}
          </button>
        ))}
      </div>

      <section className="orders-results" aria-live="polite" aria-busy={loading}>
        {loading ? <LoadingState label="Gathering your orders…" /> : error ? (
          <ErrorState message={error} onRetry={() => setReloadVersion((version) => version + 1)} />
        ) : dateRangeError ? (
          <EmptyState title="Adjust your date range"><span>Choose an end date on or after the start date.</span></EmptyState>
        ) : orders.length ? (
          <div className="orders-list">
            {orders.map((order) => {
              const firstItem = order.items?.[0];
              const itemCount = (order.items || []).reduce((total, item) => total + Number(item.quantity || 0), 0);
              const deliveryStatus = order.shipmentStatus || order.orderStatus;
              return (
                <article className="account-order-card luxury-order-card" key={order._id}>
                  <header className="order-card-header">
                    <div>
                      <span className="eyebrow">ORDER PLACED · {formatDate(order.createdAt)}</span>
                      <strong>{order.orderNumber}</strong>
                    </div>
                    <span className={`status-pill ${statusClass(order.orderStatus)}`}>{titleCase(order.orderStatus)}</span>
                  </header>
                  <div className="order-card-body">
                    <div className="order-thumb luxury-order-thumb" data-image-error={!firstItem?.image ? 'true' : undefined}>
                      {firstItem?.image && (
                        <ResponsiveImage
                          src={firstItem.image}
                          alt={firstItem.productName || 'Saree from this order'}
                          loading="lazy"
                          decoding="async"
                          width="110"
                          height="135"
                          sizes="(max-width: 760px) 76px, 96px"
                          onError={(event) => { event.currentTarget.hidden = true; event.currentTarget.closest('.order-thumb')?.setAttribute('data-image-error', 'true'); }}
                        />
                      )}
                      <span className="order-image-fallback" aria-hidden="true"><Package size={22} /></span>
                    </div>
                    <div className="order-card-product">
                      <strong className="order-card-product-name">{firstItem?.productName || 'Your Nishree order'}</strong>
                      {firstItem?.categoryName && <span>{firstItem.categoryName}</span>}
                      {firstItem && <span>SKU · {firstItem.sku || 'Not available'}</span>}
                      <span>Quantity · {firstItem?.quantity ?? itemCount}</span>
                      {order.items?.length > 1 && <span>{itemCount} items across {order.items.length} designs</span>}
                    </div>
                    <div className="order-card-status order-payment-status">
                      <span>Payment</span>
                      <span className={`account-status-badge ${paymentTone(order.paymentStatus)}`}>{paymentLabel(order.paymentStatus)}</span>
                    </div>
                    <div className="order-card-status order-delivery-status">
                      <span>Delivery</span>
                      <span className={`account-status-badge ${deliveryTone(deliveryStatus)}`}>{deliveryLabel(order)}</span>
                      {order.estimatedDeliveryAt && <time dateTime={order.estimatedDeliveryAt}>Est. {formatDate(order.estimatedDeliveryAt)}</time>}
                    </div>
                    <div className="order-card-amount">
                      <span>Order total</span>
                      <strong>{formatPrice(order.totalAmount, order.currency)}</strong>
                    </div>
                    <div className="order-card-actions">
                      <Link to={`/account/orders/${order._id}`} className="button button-outline"><Truck size={15} aria-hidden="true" /> Track order</Link>
                      <Link to={`/account/orders/${order._id}`} className="order-view-link">View details <ArrowRight size={14} aria-hidden="true" /></Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState title={noOrders ? 'Your first Nishree order is still ahead.' : 'No matching orders'}>
            <span>{noOrders ? 'When you place an order, its details and updates will appear here.' : 'Try a different search or status, or clear the filters to see your full order history.'}</span>
            {noOrders && <Link to="/shop" className="button button-primary"><Package size={15} aria-hidden="true" /> Explore the collection</Link>}
            {!noOrders && hasFilters && <button type="button" className="button button-outline" onClick={clearFilters}>Clear filters</button>}
          </EmptyState>
        )}
      </section>

      {!loading && !error && pagination?.totalPages > 1 && (
        <nav className="pagination orders-pagination" aria-label="Order pages">
          <button className="button button-quiet" type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
            <ArrowLeft size={15} aria-hidden="true" /> Previous
          </button>
          <div className="orders-page-numbers">
            {pageItems.map((pageNumber, index) => (
              <span className="orders-page-number-group" key={pageNumber}>
                {index > 0 && pageNumber - pageItems[index - 1] > 1 && <span className="orders-page-ellipsis" aria-hidden="true">…</span>}
                <button
                  type="button"
                  className={pageNumber === page ? 'is-current' : ''}
                  aria-current={pageNumber === page ? 'page' : undefined}
                  aria-label={`Page ${pageNumber}`}
                  onClick={() => setPage(pageNumber)}
                >
                  {pageNumber}
                </button>
              </span>
            ))}
          </div>
          <button className="button button-quiet" type="button" disabled={page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)}>
            Next <ArrowRight size={15} aria-hidden="true" />
          </button>
        </nav>
      )}
    </div>
  );
}
