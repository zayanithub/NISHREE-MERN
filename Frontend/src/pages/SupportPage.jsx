import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Headphones,
  Mail,
  MessageCircle,
  Package,
  RefreshCw,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';
import { customerApi } from '../api/customerApi';
import { normalizeApiError } from '../api/client';
import { useAuth } from '../auth/useAuth';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { useStoreSettings } from '../settings/useStoreSettings';
import { formatDate } from '../utils/format';
import './SupportPage.css';

const categories = [
  ['order_issue', 'Order issue'],
  ['payment_issue', 'Payment issue'],
  ['delivery_issue', 'Delivery issue'],
  ['return_exchange', 'Return / exchange'],
  ['product_related', 'Product related'],
  ['account_issue', 'Account issue'],
  ['other', 'Other'],
];

const statusLabels = {
  open: 'Open',
  in_progress: 'In progress',
  waiting_for_customer: 'Waiting for you',
  resolved: 'Resolved',
  closed: 'Closed',
};

const helpTopics = [
  { key: 'contact', title: 'Contact Us', description: 'Send a note to our customer care team.', Icon: Mail },
  { key: 'whatsapp', title: 'WhatsApp Support', description: 'Chat with our support team.', Icon: MessageCircle },
  { key: 'call', title: 'Call Support', description: 'Speak with our team by phone.', Icon: Headphones },
  { key: 'orders', title: 'Order Assistance', description: 'Get help with orders and deliveries.', Icon: Package },
  { key: 'returns', title: 'Returns & Refunds', description: 'Find help with a return or refund request.', Icon: RefreshCw },
  { key: 'faqs', title: 'Frequently Asked Questions', description: 'Browse answers to common questions.', Icon: CircleHelp },
];

const faqGroups = [
  { category: 'Orders', items: [{ question: 'How can I track my order?', answer: 'Open My Orders and choose Track Order to see the shipment information currently provided by the courier.' }] },
  { category: 'Payments', items: [{ question: 'How can I retry a failed payment?', answer: 'Open the order details page for an unpaid eligible order and use the secure payment action shown there.' }] },
  { category: 'Shipping', items: [{ question: 'Where can I see delivery updates?', answer: 'Delivery updates appear in My Orders as they are provided by the courier.' }] },
  { category: 'Returns', items: [{ question: 'How can I request a return?', answer: 'Open Returns & Exchanges to review eligible delivered items and submit a request within seven days of delivery.' }] },
  { category: 'Refunds', items: [{ question: 'Where can I check my refund status?', answer: 'Open Returns & Exchanges to follow return milestones, or check your order details for payment updates.' }] },
  { category: 'Account', items: [{ question: 'How can I update my delivery address?', answer: 'Manage saved delivery details from Address Book. Contact support if you need help with an order already placed.' }] },
];

const customerLabel = (ticket) => categories.find(([key]) => key === ticket.category)?.[1] || 'Other';

function SupportTicketCard({ ticket }) {
  return (
    <article className="support-ticket-card">
      <div className="support-ticket-card-main">
        <span className="support-ticket-number">{ticket.ticketNumber}</span>
        <Link to={`/account/support/${ticket._id}`} className="support-ticket-subject">{ticket.subject}</Link>
        <span className="support-ticket-meta">{customerLabel(ticket)}{ticket.order?.orderNumber ? ` · ${ticket.order.orderNumber}` : ''}</span>
        {ticket.latestResponse && <p className="support-ticket-response"><strong>Latest reply:</strong> {ticket.latestResponse.message}</p>}
      </div>
      <div className="support-ticket-card-side">
        <span className={`account-status-badge support-status-${ticket.status}`}>{statusLabels[ticket.status] || ticket.status}</span>
        <time dateTime={ticket.createdAt}><CalendarDays size={13} aria-hidden="true" /> {formatDate(ticket.createdAt)}</time>
        <Link to={`/account/support/${ticket._id}`} aria-label={`Open support request ${ticket.ticketNumber}`}>View request <ArrowRight size={14} aria-hidden="true" /></Link>
      </div>
    </article>
  );
}

export default function SupportPage() {
  const { ticketId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const settings = useStoreSettings();
  const [orders, setOrders] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [ticketPage, setTicketPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [replying, setReplying] = useState(false);
  const [category, setCategory] = useState(categories[0][0]);
  const [orderId, setOrderId] = useState('');
  const [contactPhone, setContactPhone] = useState(null);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ticketResult, orderResult] = await Promise.allSettled([
        customerApi.supportTickets({ page: 1, limit: 10 }),
        customerApi.orders({ page: 1, limit: 50, sort: 'latest' }),
      ]);

      if (ticketResult.status === 'fulfilled') {
        setTickets(ticketResult.value.tickets || []);
        setPagination(ticketResult.value.pagination || null);
        setTicketPage(1);
      } else {
        setError(normalizeApiError(ticketResult.reason).message);
      }

      if (orderResult.status === 'fulfilled') {
        setOrders(orderResult.value.orders || []);
        const requestedOrder = searchParams.get('orderId') || '';
        setOrderId((orderResult.value.orders || []).some((order) => String(order._id) === requestedOrder) ? requestedOrder : '');
      } else {
        setOrders([]);
        setOrderId('');
        toast.error(`${normalizeApiError(orderResult.reason).message} You can still submit a general support request.`);
      }

      const requestedCategory = searchParams.get('category');
      if (categories.some(([key]) => key === requestedCategory)) setCategory(requestedCategory);
    } catch (requestError) {
      setError(normalizeApiError(requestError).message);
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  const loadMoreTickets = async () => {
    const nextPage = ticketPage + 1;
    setLoadingMore(true);
    try {
      const result = await customerApi.supportTickets({ page: nextPage, limit: 10 });
      setTickets((current) => [...current, ...(result.tickets || [])]);
      setPagination(result.pagination || null);
      setTicketPage(nextPage);
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
    } finally {
      setLoadingMore(false);
    }
  };

  const loadTicket = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setTicket(await customerApi.supportTicket(ticketId));
    } catch (requestError) {
      setError(normalizeApiError(requestError).message);
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (ticketId) void loadTicket();
      else void loadList();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [ticketId, loadList, loadTicket]);

  const phoneDigits = String(settings.whatsappNumber || '').replace(/\D/g, '');
  const whatsappUrl = useMemo(() => {
    if (phoneDigits) return `https://wa.me/${phoneDigits}?text=${encodeURIComponent('Hello Nishree Attire, I need help with my account.')}`;
    if (!settings.whatsappUrl) return '';
    try {
      const url = new URL(settings.whatsappUrl);
      if (url.protocol !== 'https:') return '';
      const currentText = url.searchParams.get('text') || '';
      url.searchParams.set('text', `${currentText}${currentText ? '\n' : ''}Hello Nishree Attire, I need help with my account.`);
      return url.toString();
    } catch {
      return '';
    }
  }, [phoneDigits, settings.whatsappUrl]);
  const rawPhone = String(settings.supportPhone || '').trim();
  const phoneDigitsOnly = rawPhone.replace(/\D/g, '');
  const phoneUrl = phoneDigitsOnly ? `${rawPhone.startsWith('+') ? '+' : ''}${phoneDigitsOnly}` : '';
  const supportContactPhone = contactPhone ?? user?.phone ?? '';
  const selectedOrder = useMemo(() => orders.find((order) => String(order._id) === orderId), [orders, orderId]);

  const chooseTopic = (nextCategory) => {
    setCategory(nextCategory);
    document.getElementById('support-request-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    document.getElementById('support-subject')?.focus({ preventScroll: true });
  };

  const submitRequest = async (event) => {
    event.preventDefault();
    const errors = {};
    if (!user?.name?.trim()) errors.name = 'Add your name to your account before submitting a request.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(user?.email || ''))) errors.email = 'A valid email address is required on your account.';
    if (supportContactPhone.trim() && !/^[+]?[0-9\s().-]{7,20}$/.test(supportContactPhone.trim())) errors.contactPhone = 'Enter a valid phone number.';
    if (subject.trim().length < 3) errors.subject = 'Enter a subject with at least 3 characters.';
    if (message.trim().length < 10) errors.message = 'Please describe the issue in at least 10 characters.';
    if (subject.trim().length > 150) errors.subject = 'The subject must be 150 characters or fewer.';
    if (message.trim().length > 3000) errors.message = 'The message must be 3,000 characters or fewer.';
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setCreating(true);
    try {
      const created = await customerApi.createSupportTicket({
        ...(orderId ? { orderId } : {}),
        ...(supportContactPhone.trim() ? { contactPhone: supportContactPhone.trim() } : {}),
        category,
        subject: subject.trim(),
        message: message.trim(),
      });
      toast.success(`Support request ${created.ticketNumber} was submitted.`);
      navigate(`/account/support/${created._id}`);
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
    } finally {
      setCreating(false);
    }
  };

  const submitReply = async (event) => {
    event.preventDefault();
    if (reply.trim().length < 10 || reply.trim().length > 3000) {
      toast.error('Replies must be between 10 and 3,000 characters.');
      return;
    }
    setReplying(true);
    try {
      const updated = await customerApi.replyToSupportTicket(ticket._id, reply.trim());
      setTicket(updated);
      setReply('');
      toast.success('Your reply was added to the request.');
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
    } finally {
      setReplying(false);
    }
  };

  if (loading) {
    return <div className="page-wrap support-page"><LoadingState label={ticketId ? 'Opening your support request…' : 'Gathering your support options…'} /></div>;
  }

  if (error) {
    return <div className="page-wrap support-page"><ErrorState message={error} onRetry={() => void (ticketId ? loadTicket() : loadList())} /></div>;
  }

  if (ticketId && ticket) {
    return (
      <div className="page-wrap support-page">
        <nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/account">My account</Link><span>/</span><Link to="/account/support">Support</Link><span>/</span><span aria-current="page">{ticket.ticketNumber}</span></nav>
        <header className="account-story-page-header support-page-heading">
          <div><span className="eyebrow">CUSTOMER SUPPORT</span><h1>Your support request</h1><p className="account-page-intro">Follow replies and updates for this request in one place.</p></div>
          <Link className="button button-outline" to="/account/support"><ArrowLeft size={15} /> All requests</Link>
        </header>
        <section className="support-ticket-detail">
          <div className="support-ticket-detail-heading">
            <div><span className="support-ticket-number">{ticket.ticketNumber}</span><h2>{ticket.subject}</h2><p>{customerLabel(ticket)}{ticket.order?.orderNumber ? ` · ${ticket.order.orderNumber}` : ''} · Submitted {formatDate(ticket.createdAt)}</p></div>
            <span className={`account-status-badge support-status-${ticket.status}`}>{statusLabels[ticket.status] || ticket.status}</span>
          </div>
          <ol className="support-conversation" aria-label="Support conversation">
            {(ticket.messages || []).map((entry, index) => (
              <li className={`support-message${entry.senderType === 'admin' ? ' is-support' : ''}`} key={`${entry.createdAt}-${index}`}>
                <div><strong>{entry.senderType === 'admin' ? 'Nishree Support' : 'You'}</strong><time dateTime={entry.createdAt}>{formatDate(entry.createdAt)}</time></div>
                <p>{entry.message}</p>
              </li>
            ))}
          </ol>
          {ticket.status === 'closed' ? (
            <p className="support-closed-note"><CheckCircle2 size={17} /> This request is closed. Create a new request if you need more help.</p>
          ) : (
            <form className="support-reply-form" onSubmit={(event) => void submitReply(event)}>
              <label htmlFor="support-reply">Add a reply</label>
              <textarea id="support-reply" value={reply} onChange={(event) => setReply(event.target.value)} minLength={10} maxLength={3000} rows={4} required placeholder="Add any details that will help us assist you." />
              <button className="button button-primary" type="submit" disabled={replying || reply.trim().length < 10}>{replying ? 'Sending reply…' : 'Send reply'} <Send size={14} /></button>
            </form>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="page-wrap support-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/account">My account</Link><span>/</span><span aria-current="page">Support</span></nav>
      <header className="account-story-page-header support-page-heading">
        <div><span className="eyebrow">YOUR NISHREE STORY</span><h1>How Can We Help You?</h1><p className="account-page-intro">We're here to make your Nishree shopping experience effortless.</p></div>
      </header>

      <section className="support-section" aria-labelledby="support-quick-help">
        <div className="support-section-heading"><div><span className="eyebrow">A helpful place to start</span><h2 id="support-quick-help">Choose how we can help</h2></div></div>
        <div className="support-topic-grid">
          {helpTopics.map(({ key, title, description, Icon }) => {
            const details = key === 'contact' ? settings.supportEmail || 'Send a message to our team'
              : key === 'whatsapp' ? settings.whatsappNumber || (whatsappUrl ? 'Chat with our support team' : 'WhatsApp is not configured')
                : key === 'call' ? settings.supportPhone || 'Phone support is not configured'
                  : description;
            let action;
            if (key === 'contact') action = <button type="button" onClick={() => chooseTopic('other')}>Send message <ArrowRight size={14} aria-hidden="true" /></button>;
            else if (key === 'whatsapp' && whatsappUrl) action = <a href={whatsappUrl} target="_blank" rel="noreferrer">Start chat <ArrowRight size={14} aria-hidden="true" /></a>;
            else if (key === 'call' && phoneUrl) action = <a href={`tel:${phoneUrl}`}>Call now <ArrowRight size={14} aria-hidden="true" /></a>;
            else if (key === 'orders') action = <Link to="/account/orders">Track orders <ArrowRight size={14} aria-hidden="true" /></Link>;
            else if (key === 'returns') action = <Link to="/account/returns">Get help <ArrowRight size={14} aria-hidden="true" /></Link>;
            else if (key === 'faqs') action = <a href="#support-faq-heading" onClick={(event) => { event.preventDefault(); document.getElementById('support-faq-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>View FAQs <ArrowRight size={14} aria-hidden="true" /></a>;
            else action = <button type="button" onClick={() => chooseTopic('other')}>Send a message <ArrowRight size={14} aria-hidden="true" /></button>;
            return (
            <article className="support-topic-card" key={key}>
              <span className="support-topic-icon"><Icon size={19} aria-hidden="true" /></span>
              <div><h3>{title}</h3><p>{details}</p><small>{description}</small></div>
              {action}
            </article>
          );})}
        </div>
      </section>

      <section className="support-request-section" id="support-request-form" aria-labelledby="support-request-heading">
        <div className="support-section-heading"><div><span className="eyebrow">We’ll follow up in your account</span><h2 id="support-request-heading">Submit a support request</h2><p>Your request is securely linked to your signed-in account. We’ll show your ticket number and replies here.</p></div></div>
        <form className="support-request-form" onSubmit={(event) => void submitRequest(event)} noValidate>
          <div className="support-identity-fields">
            <label>Customer name<input value={user?.name || ''} readOnly aria-readonly="true" />{fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}</label>
            <label>Email address<input type="email" value={user?.email || ''} readOnly aria-readonly="true" />{fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}</label>
            <label>Phone number <span className="optional-label">Optional</span><input type="tel" value={supportContactPhone} onChange={(event) => setContactPhone(event.target.value)} maxLength={20} autoComplete="tel" placeholder="Add a number we can reach you on" aria-invalid={Boolean(fieldErrors.contactPhone)} />{fieldErrors.contactPhone && <span className="field-error">{fieldErrors.contactPhone}</span>}</label>
          </div>
          <div className="support-request-fields">
            <label>Issue category<select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
            <label>Related order <span className="optional-label">Optional</span><select value={orderId} onChange={(event) => setOrderId(event.target.value)}><option value="">No specific order</option>{orders.map((order) => <option key={order._id} value={order._id}>{order.orderNumber} · {order.orderStatus?.replaceAll('_', ' ')}</option>)}</select></label>
          </div>
          {selectedOrder && <p className="support-order-context"><Package size={14} aria-hidden="true" /> Linked to {selectedOrder.orderNumber}.</p>}
          <label htmlFor="support-subject">Subject<input id="support-subject" value={subject} onChange={(event) => setSubject(event.target.value)} minLength={3} maxLength={150} required placeholder="A short summary of what you need" />{fieldErrors.subject && <span className="field-error">{fieldErrors.subject}</span>}</label>
          <label htmlFor="support-message">Message<textarea id="support-message" value={message} onChange={(event) => setMessage(event.target.value)} minLength={10} maxLength={3000} rows={6} required placeholder="Share the details that will help our team respond." />{fieldErrors.message && <span className="field-error">{fieldErrors.message}</span>}<small className="support-character-count">{message.length}/3,000 characters</small></label>
          <p className="support-attachment-note">Attachments are not currently supported for support tickets. Return requests on the Returns &amp; Exchanges page support optional product photos.</p>
          <button className="button button-primary" type="submit" disabled={creating}>{creating ? 'Submitting request…' : 'Submit request'} <ArrowRight size={15} aria-hidden="true" /></button>
        </form>
      </section>

      <section className="support-section" aria-labelledby="support-my-requests">
        <div className="support-section-heading"><div><span className="eyebrow">Your account history</span><h2 id="support-my-requests">My support requests</h2></div>{pagination?.total > 0 && <span className="support-ticket-total">{pagination.total} request{pagination.total === 1 ? '' : 's'}</span>}</div>
        {tickets.length ? <><div className="support-ticket-list">{tickets.map((item) => <SupportTicketCard key={item._id} ticket={item} />)}</div>{pagination && ticketPage < pagination.totalPages && <button className="button button-outline support-load-more" type="button" onClick={() => void loadMoreTickets()} disabled={loadingMore}>{loadingMore ? 'Loading requests…' : 'Load more requests'}</button>}</> : <EmptyState title="No support requests yet."><span>Requests you submit will appear here with their updates.</span><MessageCircle size={17} aria-hidden="true" /></EmptyState>}
      </section>

      <section className="support-faq-section" aria-labelledby="support-faq-heading">
        <div className="support-section-heading"><div><span className="eyebrow">Answers at a glance</span><h2 id="support-faq-heading">Frequently asked questions</h2></div><CircleHelp size={20} aria-hidden="true" /></div>
        <div className="support-faq-grid">{faqGroups.map(({ category: faqCategory, items }) => <section className="support-faq-category" key={faqCategory}><h3>{faqCategory}</h3><div className="support-faq-list">{items.map(({ question, answer }) => <details key={question}><summary>{question}<ChevronDown size={16} aria-hidden="true" /></summary><p>{answer}</p></details>)}</div></section>)}</div>
      </section>
    </div>
  );
}
