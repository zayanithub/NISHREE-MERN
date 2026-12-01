import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, Headphones, Inbox, Mail, MessageCircle, RefreshCw, Search, Send, UserRound, X } from 'lucide-react';
import { toast } from 'sonner';
import { normalizeApiError } from '../../api/client';
import { adminApi } from '../adminApi';
import './AdminSupportPage.css';

const ticketStatuses = ['open', 'in_progress', 'waiting_for_customer', 'resolved', 'closed'];
const statusLabels = {
  open: 'Open',
  in_progress: 'In progress',
  waiting_for_customer: 'Waiting on customer',
  resolved: 'Resolved',
  closed: 'Closed',
};
const categories = {
  order_issue: 'Order issue',
  payment_issue: 'Payment issue',
  delivery_issue: 'Delivery issue',
  return_exchange: 'Return / exchange',
  product_related: 'Product related',
  account_issue: 'Account issue',
  other: 'Other',
};
const label = (value = '') => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const statusLabel = (value = '') => statusLabels[value] || label(value);
const dateTime = (value) => value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export default function AdminSupportPage() {
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [tickets, setTickets] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [ticket, setTicket] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [reply, setReply] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState('');
  const [query, setQuery] = useState('');

  const loadList = useCallback(async () => {
    setListLoading(true);
    setListError('');
    try {
      const result = await adminApi.supportTickets({ page, limit: 25, status: statusFilter || undefined });
      setTickets(result.tickets || []);
      setPagination(result.pagination || { page: 1, totalPages: 1, total: 0 });
      if (selectedId && !(result.tickets || []).some((item) => String(item._id) === selectedId)) {
        setSelectedId('');
        setTicket(null);
      }
    } catch (requestError) {
      setTickets([]);
      setPagination({ page: 1, totalPages: 1, total: 0 });
      setListError(normalizeApiError(requestError).message);
    } finally {
      setListLoading(false);
    }
  }, [page, selectedId, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadList(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadList]);

  const loadTicket = useCallback(async () => {
    if (!selectedId) {
      setTicket(null);
      setDetailError('');
      return;
    }
    setDetailLoading(true);
    setDetailError('');
    try {
      const result = await adminApi.supportTicket(selectedId);
      setTicket(result);
      setStatus(result.status);
    } catch (requestError) {
      setDetailError(normalizeApiError(requestError).message);
    } finally {
      setDetailLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId) return undefined;
    const timer = window.setTimeout(() => { void loadTicket(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadTicket, selectedId]);

  const selectTicket = (id) => {
    setSelectedId(String(id));
    setTicket(null);
    setReply('');
    setDetailError('');
    setDetailLoading(true);
  };

  const visibleTickets = useMemo(() => {
    const searchTerm = query.trim().toLowerCase();
    if (!searchTerm) return tickets;
    return tickets.filter((item) => [
      item.ticketNumber,
      item.subject,
      item.customer?.name,
      item.customer?.email,
      item.order?.orderNumber,
      categories[item.category],
    ].some((value) => String(value || '').toLowerCase().includes(searchTerm)));
  }, [query, tickets]);

  const submitReply = async (event) => {
    event.preventDefault();
    const message = reply.trim();
    if (message.length < 10 || message.length > 3000) {
      toast.error('Replies must be between 10 and 3,000 characters.');
      return;
    }
    setBusy('reply');
    try {
      const updated = await adminApi.replyToSupportTicket(ticket._id, message);
      setTicket(updated);
      setStatus(updated.status);
      setReply('');
      toast.success('Your reply was sent. The ticket is now waiting for the customer.');
      await loadList();
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
    } finally {
      setBusy('');
    }
  };

  const saveStatus = async (event) => {
    event.preventDefault();
    if (!ticket || !ticketStatuses.includes(status) || status === ticket.status) return;
    setBusy('status');
    try {
      const updated = await adminApi.updateSupportTicketStatus(ticket._id, status);
      setTicket(updated);
      setStatus(updated.status);
      toast.success('Support request status updated.');
      await loadList();
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
    } finally {
      setBusy('');
    }
  };

  return <div className="admin-page admin-support-page">
    <header className="admin-page-heading support-page-heading">
      <div className="support-heading-copy">
        <span className="eyebrow"><Headphones size={14} aria-hidden="true" /> NISHREE CUSTOMER CARE</span>
        <h1>Support inbox</h1>
        <p>Every conversation in one place. Pick up a request, understand the context, and help your customer move forward.</p>
      </div>
      <div className="support-heading-actions">
        <div className="support-queue-summary">
          <span className="support-queue-icon"><Inbox size={16} aria-hidden="true" /></span>
          <span><strong>{pagination.total.toLocaleString('en-IN')}</strong><small>{statusFilter ? `${statusLabel(statusFilter)} requests` : 'Requests in inbox'}</small></span>
        </div>
        <button className="admin-button-secondary support-refresh-button" type="button" onClick={() => void loadList()} disabled={listLoading} aria-label="Refresh support requests">
          <RefreshCw size={15} className={listLoading ? 'is-spinning' : ''} aria-hidden="true" />
          <span>{listLoading ? 'Refreshing' : 'Refresh'}</span>
        </button>
      </div>
    </header>

    <div className="support-workspace">
      <section className="support-inbox-panel" aria-label="Support inbox requests">
        <div className="support-inbox-heading">
          <div>
            <span className="support-section-kicker">CUSTOMER CARE</span>
            <h2>Requests <span>{pagination.total.toLocaleString('en-IN')}</span></h2>
            <p>Filter and search your requests</p>
          </div>
          <span className="support-inbox-sort"><span aria-hidden="true" /> Newest first</span>
        </div>

        <nav className="support-status-filters" aria-label="Filter support requests">
          <button type="button" className={!statusFilter ? 'is-active' : ''} aria-pressed={!statusFilter} onClick={() => { setStatusFilter(''); setPage(1); }}>All requests</button>
          {ticketStatuses.map((item) => <button type="button" key={item} className={statusFilter === item ? 'is-active' : ''} aria-pressed={statusFilter === item} onClick={() => { setStatusFilter(item); setPage(1); }}>{statusLabel(item)}</button>)}
        </nav>

        <label className="support-search">
          <Search size={16} aria-hidden="true" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search current support page" placeholder="Search this page by name, subject, or ticket…" />
          {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear support search"><X size={14} aria-hidden="true" /></button>}
        </label>

        {listError ? <div className="support-empty-state is-error" role="alert">
          <span className="support-empty-icon"><CircleAlert size={20} aria-hidden="true" /></span>
          <h3>Inbox couldn’t load</h3>
          <p>{listError}</p>
          <button className="admin-button-secondary" type="button" onClick={() => void loadList()} disabled={listLoading}><RefreshCw size={14} aria-hidden="true" /> Try again</button>
        </div> : listLoading ? <div className="support-ticket-skeletons" role="status" aria-label="Loading support requests">
          {Array.from({ length: 5 }, (_, index) => <div className="support-ticket-skeleton" key={index}><span /><span /><span /></div>)}
        </div> : visibleTickets.length ? <div className="support-ticket-list">
          {visibleTickets.map((item) => <button type="button" key={item._id} className={`support-ticket-card${selectedId === String(item._id) ? ' is-selected' : ''}`} onClick={() => selectTicket(item._id)} aria-current={selectedId === String(item._id) ? 'true' : undefined}>
            <span className="support-ticket-topline">
              <span className="support-ticket-number">{item.ticketNumber}</span>
              <time dateTime={item.updatedAt || item.createdAt}>{dateTime(item.updatedAt || item.createdAt)}</time>
            </span>
            <strong className="support-ticket-subject">{item.subject}</strong>
            <span className="support-ticket-customer"><UserRound size={13} aria-hidden="true" /> {item.customer?.name || 'Customer'}{item.customer?.email ? ` · ${item.customer.email}` : ''}</span>
            <span className="support-ticket-bottomline">
              <span className={`support-status is-${item.status}`}>{statusLabel(item.status)}</span>
              <span className="support-ticket-category">{categories[item.category] || label(item.category)}</span>
              {item.order?.orderNumber && <span className="support-ticket-order">{item.order.orderNumber}</span>}
            </span>
          </button>)}
        </div> : <div className="support-empty-state">
          <span className="support-empty-icon"><Search size={19} aria-hidden="true" /></span>
          <h3>{query ? 'No matching requests' : 'Nothing in this queue'}</h3>
          <p>{query ? 'Try another name, subject, or ticket number.' : 'New customer conversations will appear here.'}</p>
          {query && <button className="admin-button-secondary" type="button" onClick={() => setQuery('')}>Clear search</button>}
        </div>}

        {!listError && !listLoading && pagination.totalPages > 1 && <div className="support-pagination">
          <span>Page {pagination.page} of {pagination.totalPages}</span>
          <div>
            <button type="button" className="admin-button-secondary" aria-label="Previous support requests page" disabled={page <= 1 || listLoading} onClick={() => setPage((current) => current - 1)}><ChevronLeft size={15} aria-hidden="true" /> Previous</button>
            <button type="button" className="admin-button-secondary" aria-label="Next support requests page" disabled={page >= pagination.totalPages || listLoading} onClick={() => setPage((current) => current + 1)}>Next <ChevronRight size={15} aria-hidden="true" /></button>
          </div>
        </div>}
      </section>

      <section className="support-detail-panel" aria-label="Selected support request">
        {!selectedId ? <div className="support-detail-placeholder">
          <span className="support-placeholder-art"><MessageCircle size={25} aria-hidden="true" /></span>
          <span className="support-section-kicker">YOUR CONVERSATION SPACE</span>
          <h2>Choose a request to begin</h2>
          <p>Select a conversation from the inbox to see the full customer story, reply, or update its status.</p>
          <div><CheckCircle2 size={14} aria-hidden="true" /> Replies and status changes stay attached to the ticket</div>
        </div> : detailLoading ? <div className="support-detail-loading" role="status"><span className="support-loading-pulse" /><strong>Opening conversation…</strong><small>Loading customer details and messages</small></div>
          : detailError ? <div className="support-empty-state is-error" role="alert">
            <span className="support-empty-icon"><CircleAlert size={20} aria-hidden="true" /></span>
            <h3>Conversation couldn’t open</h3>
            <p>{detailError}</p>
            <button className="admin-button-secondary" type="button" onClick={() => void loadTicket()}>Try again</button>
          </div>
            : ticket && <>
              <header className="support-detail-header">
                <div className="support-detail-ticket-ident">
                  <span className="support-section-kicker">{ticket.ticketNumber} <span>·</span> {categories[ticket.category] || label(ticket.category)}</span>
                  <h2>{ticket.subject}</h2>
                  <div className="support-detail-metadata">
                    <span><UserRound size={14} aria-hidden="true" /> {ticket.customer?.name || 'Customer'}</span>
                    <span><Mail size={14} aria-hidden="true" /> {ticket.customer?.email || 'Email unavailable'}</span>
                    <span><CalendarClock size={14} aria-hidden="true" /> Submitted {dateTime(ticket.createdAt)}</span>
                    {ticket.order?.orderNumber && <Link to={`/admin/orders?order=${ticket.order._id}`}>{ticket.order.orderNumber} <ArrowRight size={12} aria-hidden="true" /></Link>}
                  </div>
                  {ticket.contactPhone && <span className="support-contact-phone">Contact phone: {ticket.customer?.phone || ticket.contactPhone}</span>}
                </div>
                <span className={`support-status support-detail-status is-${ticket.status}`}>{statusLabel(ticket.status)}</span>
              </header>

              <div className="support-conversation-heading">
                <span><MessageCircle size={15} aria-hidden="true" /> Conversation</span>
                <small>{ticket.messages?.length || 0} {ticket.messages?.length === 1 ? 'message' : 'messages'}</small>
              </div>
              <ol className="support-conversation" aria-label="Ticket conversation">
                {(ticket.messages || []).map((entry, index) => <li className={`support-message${entry.senderType === 'admin' ? ' is-admin' : ''}`} key={`${entry.createdAt}-${index}`}>
                  <span className="support-message-avatar" aria-hidden="true">{entry.senderType === 'admin' ? 'N' : (ticket.customer?.name || 'C').trim().slice(0, 1).toUpperCase()}</span>
                  <div className="support-message-content">
                    <div className="support-message-meta"><strong>{entry.senderType === 'admin' ? 'Nishree Support' : ticket.customer?.name || 'Customer'}</strong><time dateTime={entry.createdAt}>{dateTime(entry.createdAt)}</time></div>
                    <p>{entry.message}</p>
                  </div>
                </li>)}
              </ol>

              {ticket.status !== 'closed' ? <form className="support-reply-composer" onSubmit={(event) => void submitReply(event)}>
                <label htmlFor="admin-support-reply">Reply to customer</label>
                <textarea id="admin-support-reply" value={reply} onChange={(event) => setReply(event.target.value)} minLength={10} maxLength={3000} rows={4} required placeholder="Write a thoughtful response…" />
                <div className="support-composer-footer"><small>{reply.length.toLocaleString('en-IN')} / 3,000 characters · Minimum 10</small><button type="submit" className="admin-button-primary" disabled={busy !== '' || reply.trim().length < 10}>{busy === 'reply' ? 'Sending reply…' : 'Send reply'} <Send size={14} aria-hidden="true" /></button></div>
              </form> : <div className="support-closed-note"><CheckCircle2 size={16} aria-hidden="true" /><span>This request is closed. Reopen it below to continue the conversation.</span></div>}

              <form className="support-status-form" onSubmit={(event) => void saveStatus(event)}>
                <div><label htmlFor="admin-support-status">Ticket status</label><small>Keep the customer updated on what happens next.</small></div>
                <select id="admin-support-status" value={status} onChange={(event) => setStatus(event.target.value)}>{ticketStatuses.map((item) => <option key={item} value={item}>{statusLabel(item)}</option>)}</select>
                <button type="submit" className="admin-button-secondary" disabled={busy !== '' || status === ticket.status}>{busy === 'status' ? 'Saving…' : 'Save status'}</button>
              </form>
            </>}
      </section>
    </div>
  </div>;
}
