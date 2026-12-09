import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  ClipboardList,
  Copy,
  IndianRupee,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { formatPrice } from '../../utils/format';
import { adminApi } from '../adminApi';
import { useAdminAuth } from '../useAdminAuth';
import { useTheme } from '../../theme/ThemeContext';
import StatusDot from '../../components/StatusDot';
import './AdminDashboard.css';

const periods = [
  { value: '7d', label: '7D', description: '7 days' },
  { value: '30d', label: '30D', description: '30 days' },
  { value: '90d', label: '90D', description: '90 days' },
];

const formatNumber = (value) => Number(value || 0).toLocaleString('en-IN');

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
};

const csvCell = (value) => {
  const safeValue = typeof value === 'string' && /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${String(safeValue ?? '').replaceAll('"', '""')}"`;
};

function MiniSparkline({ values, label }) {
  const cleanValues = values.map(Number).filter(Number.isFinite);
  if (cleanValues.length < 2) return null;

  const minimum = Math.min(...cleanValues);
  const range = Math.max(...cleanValues) - minimum || 1;
  const points = cleanValues.map((value, index) => {
    const x = index * 100 / (cleanValues.length - 1);
    const y = 28 - ((value - minimum) / range) * 22;
    return `${x},${y}`;
  }).join(' ');

  return (
    <svg className="overview-sparkline" viewBox="0 0 100 32" role="img" aria-label={label}>
      <polyline points={points} />
    </svg>
  );
}

function MetricCard({ Icon, label, value, detail, loading, unavailable, tone = 'default', sparkline, sparklineLabel }) {
  return (
    <article className={`overview-metric-card overview-tone-${tone}`}>
      <div className="overview-metric-top">
        <span className="overview-metric-icon"><Icon size={17} aria-hidden="true" /></span>
        <span className="overview-metric-label">{label}</span>
      </div>
      {loading
        ? <span className="overview-skeleton overview-skeleton-value" aria-label={`Loading ${label}`} role="status" />
        : <strong className="overview-metric-value">{value}</strong>}
      <div className="overview-metric-bottom">
        <span className="overview-metric-detail">{unavailable ? 'Data unavailable' : detail}</span>
        {!loading && <MiniSparkline values={sparkline || []} label={sparklineLabel || `${label} activity`} />}
      </div>
    </article>
  );
}

function SalesChart({ sales, loading, error, period }) {
  const days = sales?.dailySales || [];
  const width = 720;
  const height = 250;
  const padding = { top: 16, right: 12, bottom: 36, left: 58 };
  const values = days.map(({ revenue }) => Number(revenue) || 0);
  const maximum = Math.max(...values, 1);
  const points = days.map((day, index) => ({
    ...day,
    x: padding.left + (days.length > 1
      ? index * (width - padding.left - padding.right) / (days.length - 1)
      : (width - padding.left - padding.right) / 2),
    y: padding.top + (height - padding.top - padding.bottom) * (1 - (Number(day.revenue) || 0) / maximum),
  }));
  const line = points.map(({ x, y }) => `${x},${y}`).join(' ');
  const labelStride = Math.max(1, Math.ceil(days.length / 6));
  const periodDescription = periods.find(({ value }) => value === period)?.description || '30 days';

  return (
    <section className="overview-panel overview-chart-panel" aria-labelledby="overview-sales-title">
      <div className="overview-panel-heading overview-chart-heading">
        <div>
          <span className="overview-eyebrow">Revenue analytics</span>
          <h2 id="overview-sales-title">Sales performance</h2>
          <p>Eligible paid orders and delivered cash-on-delivery orders.</p>
        </div>
        <div className="overview-period-switch" role="group" aria-label="Sales chart timeframe">
          {periods.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={period === value}
              onClick={() => sales.onPeriodChange(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {loading ? (
        <div className="overview-chart-skeleton" role="status" aria-label="Loading sales chart">
          <span /><span /><span /><span />
        </div>
      ) : error ? (
        <div className="overview-empty-state overview-error-state" role="alert">{error}</div>
      ) : !days.length ? (
        <div className="overview-empty-state">No sales data is available for this period.</div>
      ) : (
        <>
          <div className="overview-chart-summary">
            <strong>{formatPrice(sales?.revenue || 0)}</strong>
            <span>Last {periodDescription} · INR</span>
          </div>
          {!values.some((value) => value > 0) && (
            <p className="overview-chart-note">No eligible captured sales were recorded in this period.</p>
          )}
          <div className="overview-chart-scroll">
            <svg
              className="overview-sales-chart"
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`Daily sales for the last ${periodDescription}`}
            >
              <title>Daily net sales</title>
              <defs>
                <linearGradient id="overview-sales-fill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" className="overview-gradient-start" />
                  <stop offset="100%" className="overview-gradient-end" />
                </linearGradient>
              </defs>
              {[0, 1, 2, 3].map((step) => {
                const y = padding.top + step * (height - padding.top - padding.bottom) / 3;
                const value = maximum * (1 - step / 3);
                return (
                  <g key={step}>
                    <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} />
                    <text x={padding.left - 9} y={y + 4} textAnchor="end">
                      {new Intl.NumberFormat('en-IN', {
                        notation: 'compact',
                        maximumFractionDigits: 0,
                      }).format(value)}
                    </text>
                  </g>
                );
              })}
              {points.length > 1 && (
                <polygon
                  className="overview-sales-area"
                  points={`${padding.left},${height - padding.bottom} ${line} ${width - padding.right},${height - padding.bottom}`}
                />
              )}
              {points.length > 1 && <polyline className="overview-sales-line" points={line} />}
              {points.map((point, index) => (
                <g key={point.date}>
                  <circle className="overview-sales-point" cx={point.x} cy={point.y} r="3">
                    <title>{`${point.date}: ${formatPrice(point.revenue)}`}</title>
                  </circle>
                  {(index % labelStride === 0 || index === points.length - 1) && (
                    <text
                      className="overview-chart-date"
                      x={point.x}
                      y={height - 10}
                      textAnchor="middle"
                    >
                      {new Date(`${point.date}T00:00:00Z`).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        timeZone: 'UTC',
                      })}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          </div>
        </>
      )}
    </section>
  );
}

function OperationsPanel({ metrics, loading, unavailable }) {
  const queues = [
    { key: 'pendingOrders', label: 'Orders to process', Icon: ShoppingBag, to: '/admin/orders?status=open' },
    { key: 'lowStockItems', label: 'Low-stock products', Icon: Boxes, to: '/admin/inventory' },
    { key: 'pendingReturns', label: 'Open return requests', Icon: RefreshCw, to: '/admin/aftercare' },
    { key: 'pendingExchanges', label: 'Open exchanges', Icon: Package, to: '/admin/aftercare' },
  ];

  return (
    <section className="overview-panel overview-operations-panel" aria-labelledby="overview-operations-title">
      <div className="overview-panel-heading">
        <div>
          <span className="overview-eyebrow">Operational queue</span>
          <h2 id="overview-operations-title">Needs attention</h2>
        </div>
        <span className="overview-live-indicator"><span />Open</span>
      </div>
      <div className="overview-queue-list">
        {queues.map(({ key, label, Icon, to }) => {
          const count = Number(metrics[key] || 0);
          const clear = !unavailable && count === 0;
          return (
            <Link className="overview-queue-row" key={key} to={to}>
              <span className={`overview-queue-icon${clear ? ' is-clear' : ''}`}>
                <Icon size={16} aria-hidden="true" />
              </span>
              <span className="overview-queue-label">{label}</span>
              {loading
                ? <span className="overview-skeleton overview-skeleton-count" aria-hidden="true" />
                : <strong className={`overview-queue-count${clear ? ' is-clear' : ''}`}>{unavailable ? '—' : formatNumber(count)}</strong>}
              <ArrowUpRight size={14} className="overview-queue-arrow" aria-hidden="true" />
            </Link>
          );
        })}
      </div>
      <Link className="overview-text-link" to="/admin/orders">
        Open operations <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </section>
  );
}

function ActivityTable({ activeTab, orders, products, loading, error, search }) {
  if (loading) {
    return (
      <div className="overview-table-skeleton" role="status" aria-label="Loading store activity">
        {[0, 1, 2, 3].map((row) => <span key={row} />)}
      </div>
    );
  }

  if (error) return <div className="overview-empty-state overview-error-state" role="alert">{error}</div>;

  if (activeTab === 'orders') {
    if (!orders.length) {
      return <div className="overview-empty-state">{search ? 'No recent orders match this search.' : 'No recent orders have been placed yet.'}</div>;
    }
    return (
      <div className="overview-table-scroll">
        <table className="overview-table">
          <thead>
            <tr>
              <th scope="col">Order</th>
              <th scope="col">Customer</th>
              <th scope="col">Placed</th>
              <th scope="col">Payment</th>
              <th scope="col">Status</th>
              <th className="is-numeric" scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => {
              const status = String(order.orderStatus || 'pending').toLowerCase().replaceAll('_', '-');
              return (
                <tr key={order._id}>
                  <td><Link className="overview-order-link" to={`/admin/orders?order=${order._id}`}>{order.orderNumber}</Link></td>
                  <td><span className="overview-table-primary">{order.customerName || 'Customer'}</span><small>{order.customerEmail}</small></td>
                  <td className="overview-date">{formatDate(order.createdAt)}</td>
                  <td>{String(order.paymentMethod || '—').replaceAll('_', ' ')}<small>{String(order.paymentStatus || '—').replaceAll('_', ' ')}</small></td>
                  <td><span className={`overview-status overview-status-${status}`}>{String(order.orderStatus || 'pending').replaceAll('_', ' ')}</span></td>
                  <td className="is-numeric overview-currency">{formatPrice(order.totalAmount, order.currency)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  if (!products.length) {
    return <div className="overview-empty-state">{search ? 'No products match this search.' : 'No product sales are recorded for this period.'}</div>;
  }
  return (
    <div className="overview-table-scroll">
      <table className="overview-table">
        <thead>
          <tr>
            <th scope="col">Product</th>
            <th scope="col">SKU</th>
            <th className="is-numeric" scope="col">Units sold</th>
            <th className="is-numeric" scope="col">Sales</th>
          </tr>
        </thead>
        <tbody>
          {products.map((product, index) => (
            <tr key={product.productId || product.sku}>
              <td><span className="overview-product-rank">{String(index + 1).padStart(2, '0')}</span><span className="overview-table-primary">{product.name}</span></td>
              <td>{product.sku || '—'}</td>
              <td className="is-numeric overview-number">{formatNumber(product.unitsSold)}</td>
              <td className="is-numeric overview-currency">{formatPrice(product.sales)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AdminDashboardPage() {
  const { admin } = useAdminAuth();
  const { theme } = useTheme();
  const [data, setData] = useState(null);
  const [sales, setSales] = useState(null);
  const [error, setError] = useState({ key: '', message: '' });
  const [salesError, setSalesError] = useState({ key: '', message: '' });
  const [loadedKey, setLoadedKey] = useState('');
  const [salesLoadedKey, setSalesLoadedKey] = useState('');
  const [period, setPeriod] = useState('30d');
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeTab, setActiveTab] = useState('orders');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    const requestKey = `${period}:${refreshKey}`;
    Promise.allSettled([
      adminApi.overview({ period }),
      adminApi.sales({ period }),
    ]).then(([overviewResult, salesResult]) => {
      if (!active) return;
      if (overviewResult.status === 'fulfilled') setData(overviewResult.value);
      setError({
        key: requestKey,
        message: overviewResult.status === 'rejected'
          ? overviewResult.reason.response?.data?.message || 'The store overview could not be loaded.'
          : '',
      });
      if (salesResult.status === 'fulfilled') setSales(salesResult.value);
      setSalesError({
        key: requestKey,
        message: salesResult.status === 'rejected'
          ? salesResult.reason.response?.data?.message || 'Sales analytics could not be loaded.'
          : '',
      });
      setLoadedKey(requestKey);
      setSalesLoadedKey(requestKey);
    });
    return () => { active = false; };
  }, [period, refreshKey]);

  const requestKey = `${period}:${refreshKey}`;
  const loading = loadedKey !== requestKey;
  const salesLoading = salesLoadedKey !== requestKey;
  const metrics = data?.metrics || {};
  const dailySales = sales?.dailySales || [];
  const netSalesSeries = dailySales.map(({ revenue }) => Number(revenue) || 0);
  const paidOrdersSeries = dailySales.map(({ orderCount }) => Number(orderCount) || 0);
  const averageOrderSeries = dailySales.map(({ revenue, orderCount }) => (
    Number(orderCount) > 0 ? Number(revenue) / Number(orderCount) : 0
  ));
  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    const orders = data?.recentOrders || [];
    return query
      ? orders.filter((order) => [order.orderNumber, order.customerName, order.customerEmail, order.orderStatus]
        .some((value) => String(value || '').toLowerCase().includes(query)))
      : orders;
  }, [data?.recentOrders, search]);
  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const products = sales?.topProducts || [];
    return query
      ? products.filter((product) => `${product.name} ${product.sku}`.toLowerCase().includes(query))
      : products;
  }, [sales?.topProducts, search]);

  const copyEmail = async () => {
    if (!admin?.email) {
      toast.error('There is no admin email available to copy.');
      return;
    }
    if (!navigator.clipboard?.writeText) {
      toast.error('Clipboard access is unavailable in this browser.');
      return;
    }
    try {
      await navigator.clipboard.writeText(admin.email);
      toast.success('Admin email copied.');
    } catch {
      toast.error('The admin email could not be copied.');
    }
  };

  const exportReport = () => {
    if (!data && !sales) {
      toast.error('The overview report is not ready to export.');
      return;
    }
    const rows = [
      ['Nishree Attire · Account overview'],
      ['Reporting period', periods.find(({ value }) => value === period)?.description || period],
      ['Metric', 'Value'],
      ['Net sales', metrics.netSales ?? sales?.revenue ?? ''],
      ['Orders placed', metrics.ordersInPeriod ?? ''],
      ['Average order value', metrics.averageOrderValue ?? ''],
      ['Total customers', metrics.totalCustomers ?? ''],
      ['Low-stock items', metrics.lowStockItems ?? ''],
      [],
      ['Date', 'Eligible orders', 'Net sales'],
      ...(sales?.dailySales || []).map((day) => [day.date, day.orderCount, day.revenue]),
    ];
    const content = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
    const file = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `nishree-overview-${period}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    toast.success('Overview report exported.');
  };

  const initial = admin?.name?.trim()?.[0]?.toUpperCase() || 'N';
  const metricCards = [
    {
      label: 'Net sales',
      Icon: IndianRupee,
      value: data ? formatPrice(metrics.netSales ?? 0) : '—',
      detail: 'Eligible sales · selected period',
      loading,
      unavailable: !data,
      sparkline: netSalesSeries,
      sparklineLabel: 'Daily net sales trend',
    },
    {
      label: 'Eligible orders',
      Icon: ClipboardList,
      value: sales ? formatNumber(sales.orderCount) : '—',
      detail: 'Paid and delivered COD orders',
      loading: salesLoading,
      unavailable: !sales,
      sparkline: paidOrdersSeries,
      sparklineLabel: 'Daily eligible order trend',
    },
    {
      label: 'Average order value',
      Icon: ShoppingBag,
      value: data ? formatPrice(metrics.averageOrderValue ?? 0) : '—',
      detail: 'Net sales per eligible order',
      loading,
      unavailable: !data,
      sparkline: averageOrderSeries,
      sparklineLabel: 'Daily average order value trend',
    },
    {
      label: 'Total customers',
      Icon: UsersRound,
      value: data ? formatNumber(metrics.totalCustomers) : '—',
      detail: data ? `${formatNumber(metrics.newCustomers)} new in this period` : 'Data unavailable',
      loading,
      unavailable: !data,
      tone: 'indigo',
    },
  ];

  return (
    <div className="admin-page admin-overview-page">
      <header className="overview-page-heading">
        <div>
          <div className="overview-breadcrumb"><span>Workspace</span><span aria-hidden="true">/</span><strong>Overview</strong></div>
          <h1>Account overview</h1>
          <p>Store performance and the work that needs your attention.</p>
        </div>
        <div className="overview-heading-actions">
          <button
            className="overview-icon-button"
            type="button"
            aria-label="Refresh overview"
            title="Refresh overview"
            onClick={() => setRefreshKey((value) => value + 1)}
            disabled={loading || salesLoading}
          >
            <RefreshCw size={16} aria-hidden="true" />
          </button>
          <button className="overview-button overview-button-secondary" type="button" onClick={exportReport} disabled={loading || salesLoading}>
            <ArrowDownToLine size={16} aria-hidden="true" /> Export report
          </button>
          <Link className="overview-button overview-button-primary" to="/admin/products">
            <Plus size={17} aria-hidden="true" /> Add product
          </Link>
        </div>
      </header>

      {error.key === requestKey && error.message && <p className="overview-alert" role="alert">{error.message}</p>}

      <div className="overview-bento-grid">
        <section className="overview-panel overview-profile-panel">
          <div className="overview-profile-topline">
            <span className="overview-eyebrow">Organization account</span>
            <span className="overview-auth-pill"><ShieldCheck size={14} aria-hidden="true" /> Signed in</span>
          </div>
          <div className="overview-profile-main">
            <StatusDot
              status="online"
              label="Online"
              theme={theme}
              size="md"
              ringColor="var(--overview-surface)"
            >
              <span className="overview-avatar" aria-hidden="true">{initial}</span>
            </StatusDot>
            <div className="overview-profile-copy">
              <div className="overview-profile-name-row">
                <h2>{admin?.name || 'Administrator'}</h2>
                <span className="overview-role-pill">{admin?.role?.name || 'Store administrator'}</span>
              </div>
              <p>{admin?.email || 'Admin email unavailable'}</p>
              <div className="overview-organization"><span className="overview-org-mark">N</span><span>Nishree Attire</span></div>
            </div>
          </div>
          <div className="overview-profile-actions">
            <button className="overview-inline-button" type="button" onClick={copyEmail} disabled={!admin?.email}>
              <Copy size={14} aria-hidden="true" /> Copy admin email
            </button>
            <Link className="overview-inline-link" to="/admin/settings">Manage store details <ArrowUpRight size={14} aria-hidden="true" /></Link>
          </div>
        </section>

        <section className="overview-panel overview-store-panel">
          <div className="overview-panel-heading">
            <div><span className="overview-eyebrow">Operations snapshot</span><h2>Store workload</h2></div>
            <span className="overview-store-icon"><Boxes size={17} aria-hidden="true" /></span>
          </div>
          <div className="overview-store-summary">
            {loading
              ? <span className="overview-skeleton overview-skeleton-value" role="status" aria-label="Loading open tasks" />
              : <strong className="overview-store-count">
                {data
                  ? formatNumber(Number(metrics.pendingOrders || 0) + Number(metrics.pendingReturns || 0) + Number(metrics.pendingExchanges || 0) + Number(metrics.lowStockItems || 0))
                  : '—'}
              </strong>}
            <span>open tasks across orders, inventory and care</span>
          </div>
          <Link className="overview-button overview-button-secondary overview-store-action" to="/admin/orders">
            Review operations <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </section>

        <section className="overview-metrics-grid" aria-label="Store performance metrics">
          {metricCards.map((metric) => <MetricCard key={metric.label} {...metric} />)}
        </section>

        <SalesChart
          sales={{ ...sales, onPeriodChange: setPeriod }}
          loading={salesLoading}
          error={salesError.key === requestKey ? salesError.message : ''}
          period={period}
        />

        <OperationsPanel metrics={metrics} loading={loading} unavailable={!data} />

        <section className="overview-panel overview-activity-panel" aria-labelledby="overview-activity-title">
          <div className="overview-panel-heading overview-activity-heading">
            <div>
              <span className="overview-eyebrow">Store pulse</span>
              <h2 id="overview-activity-title">Recent activity</h2>
              <p>Real order and product activity for the selected reporting period.</p>
            </div>
            <div className="overview-activity-tools">
              <label className="overview-table-search">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={activeTab === 'orders' ? 'Search recent orders' : 'Search products'}
                  aria-label={activeTab === 'orders' ? 'Search recent orders' : 'Search products'}
                />
              </label>
              <div className="overview-tabs" role="tablist" aria-label="Recent store activity">
                <button id="overview-orders-tab" type="button" role="tab" aria-selected={activeTab === 'orders'} aria-controls="overview-activity-content" onClick={() => { setActiveTab('orders'); setSearch(''); }}>
                  Orders
                </button>
                <button id="overview-products-tab" type="button" role="tab" aria-selected={activeTab === 'products'} aria-controls="overview-activity-content" onClick={() => { setActiveTab('products'); setSearch(''); }}>
                  Top products
                </button>
              </div>
            </div>
          </div>
          <div id="overview-activity-content" role="tabpanel" aria-labelledby={activeTab === 'orders' ? 'overview-orders-tab' : 'overview-products-tab'}>
            <ActivityTable
              activeTab={activeTab}
              orders={filteredOrders}
              products={filteredProducts}
              loading={activeTab === 'orders' ? loading : salesLoading}
              error={activeTab === 'orders'
                ? (error.key === requestKey ? error.message : '')
                : (salesError.key === requestKey ? salesError.message : '')}
              search={search}
            />
          </div>
          <div className="overview-activity-footer">
            <span>Updated for {periods.find(({ value }) => value === period)?.description || period}</span>
            <Link to={activeTab === 'orders' ? '/admin/orders' : '/admin/products'}>
              View all {activeTab === 'orders' ? 'orders' : 'products'} <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section className="overview-quick-actions" aria-label="Quick actions">
          <Link to="/admin/inventory"><Boxes size={17} aria-hidden="true" /><span>Check inventory</span><ArrowUpRight size={14} aria-hidden="true" /></Link>
          <Link to="/admin/billing/invoices"><IndianRupee size={17} aria-hidden="true" /><span>Billing history</span><ArrowUpRight size={14} aria-hidden="true" /></Link>
          <Link to="/admin/customers"><UsersRound size={17} aria-hidden="true" /><span>Customer directory</span><ArrowUpRight size={14} aria-hidden="true" /></Link>
        </section>
      </div>
    </div>
  );
}
