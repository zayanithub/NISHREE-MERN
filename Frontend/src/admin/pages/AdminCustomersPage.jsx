import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, CircleAlert, Mail, Phone, Search, ShoppingBag, UserRound, X } from 'lucide-react';
import { adminApi } from '../adminApi';
import { formatPrice } from '../../utils/format';
import AdminDataTools from '../components/AdminDataTools';
import './AdminCustomersPage.css';

const title = (value = '') => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const customerInitials = (name = '') => name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'N';
const customerColumns = [
  ['Name', (customer) => customer.name],
  ['Email', (customer) => customer.email],
  ['Phone', (customer) => customer.phone || ''],
  ['Status', (customer) => title(customer.status)],
  ['Joined', (customer) => customer.createdAt ? new Date(customer.createdAt).toISOString() : ''],
];

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const modalRef = useRef(null);
  const modalCloseRef = useRef(null);
  const previousFocusRef = useRef(null);
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await adminApi.customers({ page, limit: 12, search: search || undefined });
      setCustomers(result.customers || []);
      setPagination(result.pagination || { page: 1, totalPages: 1, total: result.customers?.length || 0 });
    } catch (requestError) {
      setCustomers([]);
      setPagination({ page: 1, totalPages: 1, total: 0 });
      setError(requestError.response?.data?.message || 'Customer details could not be loaded.');
    } finally { setLoading(false); }
  }, [page, search]);
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 120);
    return () => window.clearTimeout(timer);
  }, [load]);
  const open = async (customer) => {
    previousFocusRef.current = document.activeElement;
    try { setSelected({ customer, orders: [], loading: true }); const result = await adminApi.customer(customer._id); setSelected({ ...result, loading: false }); }
    catch (requestError) { setSelected({ customer, orders: [], loading: false, error: requestError.response?.data?.message || 'Order history could not be loaded.' }); }
  };
  const isProfileOpen = selected !== null;
  useEffect(() => {
    if (!isProfileOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modalCloseRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setSelected(null);
        return;
      }
      if (event.key !== 'Tab' || !modalRef.current) return;
      const focusable = [...modalRef.current.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])')]
        .filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [isProfileOpen]);
  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };
  const clearSearch = () => {
    setSearchInput('');
    setSearch('');
    setPage(1);
  };
  const exportFilteredCustomers = async () => {
    const first = await adminApi.customers({ page: 1, limit: 100, search: search || undefined });
    const allCustomers = [...(first.customers || [])];
    for (let page = 2; page <= (first.pagination?.totalPages || 1); page += 1) {
      const result = await adminApi.customers({ page, limit: 100, search: search || undefined });
      allCustomers.push(...(result.customers || []));
    }
    return allCustomers;
  };
  const totalPages = Math.max(1, pagination.totalPages || 1);
  const firstCustomer = customers.length ? ((page - 1) * 12) + 1 : 0;
  const lastCustomer = Math.min(page * 12, pagination.total);
  const activeOnPage = customers.filter((customer) => customer.status === 'active').length;
  const recentOrderValue = (selected?.orders || []).reduce((total, order) => total + Number(order.totalAmount || 0), 0);

  return <div className="admin-page admin-customers-workspace">
    <header className="admin-page-heading customers-page-heading">
      <div className="customers-heading-copy"><span className="eyebrow"><UserRound size={14} aria-hidden="true" /> CUSTOMER RELATIONSHIPS</span><h1>Customers</h1><p>Know your community, find a profile, and follow each customer’s order story.</p></div>
      <AdminDataTools filename="nishree-customers" columns={customerColumns} rows={customers} loadRows={exportFilteredCustomers} disabled={!pagination.total || loading} />
    </header>

    <section className="customers-overview" aria-label="Customer directory summary">
      <article><span className="customers-overview-icon"><UserRound size={17} aria-hidden="true" /></span><div><small>Matching profiles</small><strong>{pagination.total.toLocaleString('en-IN')}</strong><span>{search ? 'For this search' : 'Across the customer directory'}</span></div></article>
      <article><span className="customers-overview-icon is-active"><ShoppingBag size={17} aria-hidden="true" /></span><div><small>Active on this page</small><strong>{activeOnPage.toLocaleString('en-IN')}</strong><span>Of {customers.length} profiles shown</span></div></article>
      <article><span className="customers-overview-icon is-page"><CalendarDays size={17} aria-hidden="true" /></span><div><small>Current view</small><strong>{customers.length ? `${firstCustomer}–${lastCustomer}` : '—'}</strong><span>Page {page} of {totalPages}</span></div></article>
    </section>

    <section className="customers-directory" aria-labelledby="customer-directory-title">
      <div className="customers-directory-heading">
        <div><span className="eyebrow">CUSTOMER DIRECTORY</span><h2 id="customer-directory-title">Profiles</h2><p>Search by name, email, or phone. Open a profile to see its latest orders.</p></div>
        <span className="customers-directory-count">{pagination.total.toLocaleString('en-IN')} {pagination.total === 1 ? 'profile' : 'profiles'}</span>
      </div>
      <form className="customers-search" onSubmit={submitSearch}>
        <Search size={17} aria-hidden="true" />
        <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search name, email, or phone" aria-label="Search customers" />
        {searchInput && <button className="customers-clear-search" type="button" onClick={clearSearch} aria-label="Clear customer search"><X size={15} aria-hidden="true" /></button>}
        <button className="admin-button-primary" type="submit" disabled={loading}><Search size={14} aria-hidden="true" /> Search</button>
      </form>

      {error && <p className="admin-inline-error" role="alert">{error}</p>}
      {loading ? <div className="customers-loading-grid" role="status" aria-label="Loading customer profiles">
        {Array.from({ length: 6 }, (_, index) => <div className="customers-loading-card" key={index}><span /><span /><span /></div>)}
      </div> : error ? <div className="customers-empty-state">
        <CircleAlert size={22} aria-hidden="true" /><h3>Customer directory unavailable</h3><p>We couldn’t load customer profiles. Check your connection or admin permissions and try again.</p>
        <button className="admin-button-secondary" type="button" onClick={() => void load()}>Try again</button>
      </div> : customers.length ? <div className="admin-customer-grid">
        {customers.map((customer) => <button type="button" className="admin-customer-card" key={customer._id} onClick={() => void open(customer)}>
          <span className="customers-card-heading">
            <span className="admin-customer-avatar">{customer.profileImage?.url ? <img src={customer.profileImage.url} alt="" loading="lazy" /> : customerInitials(customer.name)}</span>
            <span className={`customers-status${customer.status === 'active' ? ' is-active' : ''}`}>{title(customer.status || 'unknown')}</span>
          </span>
          <span className="customers-card-identity"><strong>{customer.name || 'Customer'}</strong><small>Member since {customer.createdAt ? new Date(customer.createdAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : '—'}</small></span>
          <span className="customers-card-contact"><span><Mail size={14} aria-hidden="true" /><span>{customer.email || 'Email not provided'}</span></span><span><Phone size={14} aria-hidden="true" /><span>{customer.phone || 'Phone not provided'}</span></span></span>
          <span className="customers-card-footer"><small>Open customer profile</small><ChevronRight size={16} aria-hidden="true" /></span>
        </button>)}
      </div> : <div className="customers-empty-state">
        <Search size={22} aria-hidden="true" /><h3>{search ? 'No profiles found' : 'No customers yet'}</h3><p>{search ? 'Try another name, email address, or phone number.' : 'Customer profiles will appear here as people create accounts or place orders.'}</p>
        {search && <button className="admin-button-secondary" type="button" onClick={clearSearch}>Clear search</button>}
      </div>}

      {!loading && !error && pagination.totalPages > 1 && <nav className="customers-pagination" aria-label="Customer profile pages">
        <span>Showing {firstCustomer}–{lastCustomer} of {pagination.total.toLocaleString('en-IN')}</span>
        <div><button className="admin-button-secondary" type="button" aria-label="Previous customer page" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}><ChevronLeft size={16} aria-hidden="true" /> Previous</button><span>Page {page} of {totalPages}</span><button className="admin-button-secondary" type="button" aria-label="Next customer page" disabled={page >= totalPages} onClick={() => setPage((current) => Math.min(totalPages, current + 1))}>Next <ChevronRight size={16} aria-hidden="true" /></button></div>
      </nav>}
    </section>

    {selected && <div className="admin-modal-backdrop customers-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
      <section className="admin-modal customers-profile-modal" ref={modalRef} role="dialog" aria-modal="true" aria-labelledby="customer-details-title" tabIndex={-1}>
        <header className="customers-modal-heading"><div><span className="eyebrow">CUSTOMER PROFILE</span><h2 id="customer-details-title">{selected.customer?.name || 'Customer'}</h2><p>Profile details and recent order activity</p></div><button ref={modalCloseRef} className="admin-icon-button" type="button" onClick={() => setSelected(null)} aria-label="Close customer profile"><X size={18} aria-hidden="true" /></button></header>
        <div className="customers-profile-hero">
          <span className="customers-profile-avatar">{selected.customer?.profileImage?.url ? <img src={selected.customer.profileImage.url} alt="" /> : customerInitials(selected.customer?.name)}</span>
          <div><strong>{selected.customer?.name || 'Customer'}</strong><span className={`customers-status${selected.customer?.status === 'active' ? ' is-active' : ''}`}>{title(selected.customer?.status || 'unknown')}</span></div>
        </div>
        <div className="customers-profile-facts">
          <div><Mail size={15} aria-hidden="true" /><span><small>Email</small><strong>{selected.customer?.email || 'Not provided'}</strong></span></div>
          <div><Phone size={15} aria-hidden="true" /><span><small>Phone</small><strong>{selected.customer?.phone || 'Not provided'}</strong></span></div>
          <div><CalendarDays size={15} aria-hidden="true" /><span><small>Joined</small><strong>{selected.customer?.createdAt ? new Date(selected.customer.createdAt).toLocaleDateString('en-IN') : '—'}</strong></span></div>
          <div><CalendarDays size={15} aria-hidden="true" /><span><small>Last active</small><strong>{selected.customer?.lastLoginAt ? new Date(selected.customer.lastLoginAt).toLocaleDateString('en-IN') : 'No recent sign-in'}</strong></span></div>
        </div>
        <div className="customers-orders-heading"><div><h3>Recent orders</h3><p>Latest purchases associated with this profile.</p></div>{!selected.loading && !selected.error && <span>{selected.orders?.length || 0} of latest 25</span>}</div>
        {selected.loading ? <div className="customers-order-loading" role="status">Loading order history…</div> : selected.error ? <div className="customers-empty-state is-error" role="alert"><CircleAlert size={20} aria-hidden="true" /><p>{selected.error}</p></div> : selected.orders?.length ? <>
          <div className="customers-order-summary"><span><ShoppingBag size={15} aria-hidden="true" /> {selected.orders.length} recent {selected.orders.length === 1 ? 'order' : 'orders'}</span><span>Recent order value <strong>{formatPrice(recentOrderValue, selected.orders[0]?.currency)}</strong></span></div>
          <div className="admin-customer-orders">{selected.orders.map((order) => <article key={order._id}>
            <div className="customers-order-main"><span className="customers-order-icon"><ShoppingBag size={15} aria-hidden="true" /></span><div><strong>{order.orderNumber}</strong><span>{title(order.orderStatus)} · {new Date(order.createdAt).toLocaleDateString('en-IN')}</span><small>{(order.items || []).map((item) => `${item.productName || 'Saree'} × ${item.quantity}`).join(', ') || 'Order items unavailable'}</small></div></div>
            <strong className="customers-order-amount">{formatPrice(order.totalAmount, order.currency)}</strong>
          </article>)}</div>
        </> : <div className="customers-empty-state"><ShoppingBag size={20} aria-hidden="true" /><h3>No orders yet</h3><p>This customer has no recent orders associated with their account.</p></div>}
      </section>
    </div>}
  </div>;
}
