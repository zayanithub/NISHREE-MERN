import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Package, Search, ShoppingBag, SlidersHorizontal, Truck, X } from 'lucide-react';
import { customerApi } from '../api/customerApi';
import { normalizeApiError } from '../api/client';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import CustomerOrdersTable from '../components/CustomerOrdersTable';
import ResponsiveImage from '../components/ResponsiveImage';
import { formatDate, formatPrice } from '../utils/format';
import './OrderManagement.css';

const filterOptions = [
  { key: 'all', label: 'All orders' },
  { key: 'active', label: 'In progress', status: 'active' },
  { key: 'delivered', label: 'Delivered', status: 'delivered' },
  { key: 'returned', label: 'Returns', status: 'returned' },
  { key: 'cancelled', label: 'Cancelled', status: 'cancelled' },
  { key: 'payment_failed', label: 'Payment failed', status: 'payment_failed' },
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

const progressSteps = ['Ordered', 'Packed', 'Shipped', 'Delivered'];

const titleCase = (value = '') => String(value)
  .replaceAll('_', ' ')
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

const getProgressStep = (order) => {
  const status = String(order.shipmentStatus || order.orderStatus || '').toLowerCase();
  if (status === 'delivered') return 3;
  if (['shipped', 'in_transit', 'out_for_delivery'].includes(status)) return 2;
  if (['confirmed', 'processing', 'ready_to_ship'].includes(status)) return 1;
  return 0;
};

function OrderJourney({ order }) {
  const currentStep = getProgressStep(order);
  const items = Array.isArray(order.items) ? order.items : [];
  const status = String(order.shipmentStatus || order.orderStatus || 'pending').toLowerCase();
  const arrival = order.estimatedDeliveryAt ? formatDate(order.estimatedDeliveryAt) : '';
  const progress = `${Math.max(8, (currentStep / (progressSteps.length - 1)) * 100)}%`;

  return (
    <article className="orders-journey-card">
      <div className="orders-journey-heading">
        <div>
          <span className="orders-journey-number">Order {order.orderNumber}</span>
          <h3>{arrival ? `Estimated delivery ${arrival}` : `${titleCase(status)} · placed ${formatDate(order.createdAt)}`}</h3>
        </div>
        <span className={`customer-order-badge ${status === 'delivered' ? 'is-success' : ['shipped', 'in_transit', 'out_for_delivery'].includes(status) ? 'is-info' : 'is-warning'}`}>
          {titleCase(status)}
        </span>
      </div>
      <div className="orders-progress-track" aria-hidden="true">
        <span style={{ '--orders-progress-width': progress }} />
      </div>
      <ol className="orders-progress-labels" aria-label={`Order progress for ${order.orderNumber}`}>
        {progressSteps.map((step, index) => (
          <li className={index < currentStep ? 'is-complete' : index === currentStep ? 'is-current' : ''} key={step} aria-current={index === currentStep ? 'step' : undefined}>
            {step}
          </li>
        ))}
      </ol>
      <div className="orders-journey-footer">
        <div className="orders-journey-products" aria-label={`${items.length} ${items.length === 1 ? 'design' : 'designs'} in this order`}>
          {items.slice(0, 3).map((item, index) => (
            <span className="orders-journey-image" key={item._id || `${item.sku || item.productName}-${index}`}>
              {item.image
                ? <ResponsiveImage src={item.image} alt="" loading="lazy" decoding="async" width="48" height="60" sizes="48px" />
                : <Package size={18} aria-hidden="true" />}
            </span>
          ))}
          {items.length > 3 && <span className="orders-journey-more">+{items.length - 3}</span>}
          <span className="orders-journey-total">
            {items.reduce((count, item) => count + Number(item.quantity || 0), 0)} pieces · {formatPrice(order.totalAmount, order.currency)}
          </span>
        </div>
        <Link to={`/account/orders/${order._id}`} className="orders-journey-link">
          Track package <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [onTheWay, setOnTheWay] = useState([]);
  const [onTheWayLoading, setOnTheWayLoading] = useState(true);
  const [onTheWayError, setOnTheWayError] = useState('');
  const [onTheWayReloadVersion, setOnTheWayReloadVersion] = useState(0);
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
  const [statusCountResult, setStatusCountResult] = useState({ key: '', counts: {}, error: '' });
  const [statusCountsReloadVersion, setStatusCountsReloadVersion] = useState(0);
  const [referenceTime, setReferenceTime] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadVersion, setReloadVersion] = useState(0);

  const dateRangeError = Boolean(dateFrom && dateTo && dateFrom > dateTo);
  const hasFilters = Boolean(search.trim() || filter !== 'all' || dateFrom || dateTo || sort !== 'latest');
  const statusCountKey = JSON.stringify([searchQuery, dateFrom, dateTo, statusCountsReloadVersion]);
  const statusCountResultIsCurrent = statusCountResult.key === statusCountKey;
  const statusCounts = statusCountResultIsCurrent ? statusCountResult.counts : {};
  const statusCountsLoading = !dateRangeError && !statusCountResultIsCurrent;
  const statusCountsError = statusCountResultIsCurrent ? statusCountResult.error : '';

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
    let active = true;
    customerApi.orders({ page: 1, limit: 2, status: 'active', sort: 'latest' })
      .then((result) => {
        if (active) {
          setOnTheWay(result.orders || []);
          setOnTheWayError('');
        }
      })
      .catch((requestError) => {
        if (active) {
          setOnTheWay([]);
          setOnTheWayError(normalizeApiError(requestError).message);
        }
      })
      .finally(() => {
        if (active) setOnTheWayLoading(false);
      });
    return () => { active = false; };
  }, [onTheWayReloadVersion]);

  useEffect(() => {
    const debounce = window.setTimeout(() => setSearchQuery(search.trim()), 250);
    return () => window.clearTimeout(debounce);
  }, [search]);

  useEffect(() => {
    let active = true;
    if (dateRangeError) return undefined;

    const sharedParams = {
      page: 1,
      limit: 1,
      search: searchQuery || undefined,
      ...getDateRange(dateFrom, dateTo),
    };
    Promise.all(filterOptions.map(async (option) => {
      const result = await customerApi.orders({
        ...sharedParams,
        ...(option.status ? { status: option.status } : {}),
      });
      return [option.key, result.pagination?.total ?? 0];
    }))
      .then((entries) => {
        if (active) {
          setStatusCountResult({
            key: statusCountKey,
            counts: Object.fromEntries(entries),
            error: '',
          });
        }
      })
      .catch((requestError) => {
        if (active) {
          setStatusCountResult({
            key: statusCountKey,
            counts: {},
            error: normalizeApiError(requestError).message,
          });
        }
      });

    return () => { active = false; };
  }, [dateFrom, dateRangeError, dateTo, searchQuery, statusCountKey, statusCountsReloadVersion]);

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
        setReferenceTime(Date.now());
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

  const retryStatusCounts = () => {
    setStatusCountsReloadVersion((version) => version + 1);
  };

  const retryOnTheWay = () => {
    setOnTheWayLoading(true);
    setOnTheWayReloadVersion((version) => version + 1);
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
    <div className="page-wrap orders-page luxury-orders-page orders-history-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/account">My account</Link><span aria-hidden="true">/</span><span aria-current="page">Orders</span>
      </nav>

      <header className="orders-page-header">
        <div>
          <h1>Your <em>orders</em></h1>
          <p>Every piece, from the day you chose it to the day it reaches you.</p>
        </div>
        <Link to="/shop" className="text-link">Explore the collection <ArrowRight size={16} aria-hidden="true" /></Link>
      </header>

      <section className="orders-summary-grid" aria-label="Order summary">
        <article className="orders-summary-card">
          <span className="orders-summary-icon is-total" aria-hidden="true"><ShoppingBag size={18} strokeWidth={1.8} /></span>
          <span className="orders-summary-label">All time</span>
          <strong>{summaryLoading ? '—' : summary?.total ?? '—'}</strong>
          <span>Orders placed</span>
        </article>
        <article className="orders-summary-card">
          <span className="orders-summary-icon is-active" aria-hidden="true"><Truck size={18} strokeWidth={1.8} /></span>
          <span className="orders-summary-label">On their way</span>
          <strong>{summaryLoading ? '—' : summary?.active ?? '—'}</strong>
          <span>In progress</span>
        </article>
        <article className="orders-summary-card">
          <span className="orders-summary-icon is-received" aria-hidden="true"><CheckCircle2 size={18} strokeWidth={1.8} /></span>
          <span className="orders-summary-label">Received</span>
          <strong>{summaryLoading ? '—' : summary?.delivered ?? '—'}</strong>
          <span>Orders delivered</span>
        </article>
      </section>
      {summaryError && <p className="orders-summary-error" role="status">Your order summary could not be refreshed. {summaryError} <button type="button" onClick={retrySummary}>Retry</button></p>}

      <section className="orders-on-the-way" aria-labelledby="orders-on-the-way-title">
        <div className="orders-section-heading">
          <div>
            <h2 id="orders-on-the-way-title">On the way</h2>
            <p>Your latest order updates</p>
          </div>
          {summary?.active > 2 && <span>{summary.active} active orders</span>}
        </div>
        {onTheWayLoading ? (
          <div className="orders-journey-skeleton" role="status">Checking your latest deliveries…</div>
        ) : onTheWayError ? (
          <p className="orders-on-the-way-error" role="status">Active orders could not be loaded. {onTheWayError} <button type="button" onClick={retryOnTheWay}>Retry</button></p>
        ) : onTheWay.length ? (
          <div className="orders-journey-grid">{onTheWay.map((order) => <OrderJourney key={order._id} order={order} />)}</div>
        ) : (
          <p className="orders-no-journey"><CheckCircle2 size={17} aria-hidden="true" /> No orders are in progress right now.</p>
        )}
      </section>

      <section className="orders-history-section" aria-labelledby="orders-history-title">
        <div className="orders-section-heading orders-history-heading">
          <div>
            <h2 id="orders-history-title">Order history</h2>
            <p>Search your purchases and open any order for the full details.</p>
          </div>
          {pagination?.total > 0 && <span>{pagination.total} {pagination.total === 1 ? 'order' : 'orders'}</span>}
        </div>

        <section className="orders-controls" aria-label="Search and filter orders">
          <div className="orders-toolbar">
            <label className="orders-search">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                maxLength={100}
                value={search}
                onChange={(event) => { setPage(1); setSearch(event.target.value); }}
                placeholder="Order number or saree name"
                aria-label="Search orders by order number or product name"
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
              {resultTotal ? `Showing ${firstResult}–${lastResult} of ${resultTotal}` : '0 orders'}
            </span>
            {hasFilters && <button className="orders-clear-filters" type="button" onClick={clearFilters}><X size={14} aria-hidden="true" /> Clear filters</button>}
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
              <span>{option.label}</span>
              <span className="orders-filter-count" aria-label={dateRangeError ? 'count unavailable for this date range' : statusCountsLoading ? 'count loading' : `${statusCounts[option.key] ?? 0} orders`}>
                {dateRangeError ? '—' : statusCountsLoading ? '…' : statusCounts[option.key] ?? '—'}
              </span>
            </button>
          ))}
        </div>
        {statusCountsError && <p className="orders-count-error" role="status">Status counts could not be refreshed. {statusCountsError} <button type="button" onClick={retryStatusCounts}>Retry counts</button></p>}

        <section className="orders-results" aria-live="polite" aria-busy={loading}>
          {loading ? <LoadingState label="Gathering your orders…" /> : error ? (
            <ErrorState message={error} onRetry={() => setReloadVersion((version) => version + 1)} />
          ) : dateRangeError ? (
            <EmptyState title="Adjust your date range"><span>Choose an end date on or after the start date.</span></EmptyState>
          ) : orders.length ? (
            <CustomerOrdersTable orders={orders} referenceTime={referenceTime} />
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
      </section>
    </div>
  );
}
