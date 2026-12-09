import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, ArrowRight, Clock3, Package, RotateCw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { paymentApi } from '../api/paymentApi';
import { normalizeApiError } from '../api/client';
import { useCart } from '../cart/useCart';
import { OrderConfirmationBlock } from '../components/commerce/OrderExperienceBlocks';
import { rememberWelcomeOfferPurchase } from '../components/welcomeOfferState';
import { formatPrice } from '../utils/format';
import { downloadOrderSummary } from '../utils/orderDocuments';
import './CheckoutPage.css';
import './PhonePePaymentStatusPage.css';

const POLL_INTERVAL_MS = 3000;
const MAX_AUTOMATIC_CHECKS = 40;

function PaymentStatusMark({ state, reduceMotion }) {
  const icon = state === 'captured'
    ? <svg viewBox="0 0 48 48" aria-hidden="true"><motion.path d="m13 24 7.5 7.5L35 17" initial={reduceMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduceMotion ? 0 : 0.42, delay: reduceMotion ? 0 : 0.08 }} /></svg>
    : state === 'failed'
      ? <svg viewBox="0 0 48 48" aria-hidden="true"><motion.path d="m16 16 16 16M32 16 16 32" initial={reduceMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduceMotion ? 0 : 0.38, delay: reduceMotion ? 0 : 0.08 }} /></svg>
      : state === 'unavailable'
        ? <AlertCircle size={31} strokeWidth={1.7} aria-hidden="true" />
        : <Clock3 size={31} strokeWidth={1.7} aria-hidden="true" />;

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={state}
        className={`payment-status-mark is-${state}`}
        initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduceMotion ? undefined : { opacity: 0, y: -5, scale: 0.97 }}
        transition={{ duration: reduceMotion ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
      >
        {icon}
      </motion.div>
    </AnimatePresence>
  );
}

export default function PhonePePaymentStatusPage() {
  const [searchParams] = useSearchParams();
  const paymentId = searchParams.get('paymentId') || '';
  return <PhonePePaymentStatusContent key={paymentId} paymentId={paymentId} />;
}

function PhonePePaymentStatusContent({ paymentId }) {
  const { addItem, setDrawerOpen } = useCart();
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [checksComplete, setChecksComplete] = useState(false);
  const [checking, setChecking] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const checks = useRef(0);
  const reduceMotion = Boolean(useReducedMotion());

  const checkStatus = useCallback(async () => {
    if (!paymentId) {
      setError('The payment reference is missing. Open your order history to check its latest status.');
      setChecksComplete(true);
      return null;
    }

    setChecking(true);
    setError('');
    try {
      const status = await paymentApi.phonePePaymentStatus(paymentId);
      setResult(status);
      if (status?.status === 'captured') rememberWelcomeOfferPurchase();
      return status;
    } catch (requestError) {
      setError(normalizeApiError(requestError).message);
      return null;
    } finally {
      setChecking(false);
    }
  }, [paymentId]);

  useEffect(() => {
    let active = true;
    let timer;
    checks.current = 0;

    const poll = async () => {
      if (!active) return;
      const status = await checkStatus();
      if (!active) return;
      checks.current += 1;
      if (
        status?.status === 'pending' &&
        checks.current < MAX_AUTOMATIC_CHECKS
      ) {
        timer = window.setTimeout(poll, POLL_INTERVAL_MS);
      } else {
        setChecksComplete(true);
      }
    };

    void poll();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [checkStatus]);

  const retryPayment = async () => {
    const orderId = result?.order?._id;
    if (!orderId) return;

    setRetrying(true);
    try {
      const idempotencyKey = `phonepe-retry-${orderId}-${crypto.randomUUID()}`;
      const initialized = await paymentApi.createPhonePeOrder(
        orderId,
        idempotencyKey,
      );
      if (!initialized.checkout?.redirectUrl) {
        throw new Error('PhonePe checkout could not be verified.');
      }
      window.location.assign(initialized.checkout.redirectUrl);
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
      setRetrying(false);
    }
  };

  const status = result?.status;
  const order = result?.order;
  const viewState = !result
    ? error ? 'unavailable' : 'checking'
    : status === 'captured'
      ? 'captured'
      : status === 'failed'
        ? 'failed'
        : 'pending';
  const stateCopy = {
    checking: {
      label: 'Verifying payment',
      title: 'Checking your payment',
      description: 'We’re confirming the result directly with PhonePe. This page will update as soon as we have a verified status.',
    },
    captured: {
      label: 'Payment confirmed',
      title: 'Your payment is confirmed',
      description: 'PhonePe has verified this payment. Your order details are ready below.',
    },
    failed: {
      label: 'Payment not completed',
      title: 'This payment didn’t go through',
      description: 'PhonePe could not complete this payment. Your order is saved, and a secure retry is available if the order is still awaiting payment.',
    },
    pending: {
      label: 'Payment processing',
      title: 'Your payment is still processing',
      description: 'PhonePe has not sent a final update yet. We’ll keep checking automatically; please don’t start a second payment while this one is processing.',
    },
    unavailable: {
      label: 'Status unavailable',
      title: 'We couldn’t verify the payment',
      description: 'We won’t mark an order as paid without confirmation from PhonePe. Check again in a moment or review your order history.',
    },
  }[viewState];
  const isActivelyChecking = checking || viewState === 'checking' || (status === 'pending' && !checksComplete);

  const buyAgain = async (line) => {
    const productId = line.product?._id || line.product;
    const variantId = line.variantId?._id || line.variantId;
    if (!productId) {
      toast.error('This product is no longer available to add again.');
      return false;
    }
    try {
      await addItem(String(productId), Number(line.qty) || 1, variantId ? String(variantId) : undefined, { openDrawer: false, notify: false });
      setDrawerOpen(true);
      toast.success(`${line.name} added to your bag.`);
      return true;
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
      return false;
    }
  };

  if (viewState === 'captured' && order) {
    const address = order.shippingAddress || {};
    const confirmationLines = (order.items || []).map((item, index) => ({
      id: item._id || `${item.productName || item.name || 'order-item'}-${index}`,
      name: item.productName || item.name || 'Order item',
      variant: item.variantName || (typeof item.variant === 'string' ? item.variant : ''),
      price: item.unitPrice,
      qty: item.quantity,
      lineTotal: item.lineTotal,
      image: item.image,
      product: item.product,
      variantId: item.variant,
    }));
    const confirmationAddress = [
      address.fullName,
      address.addressLine1,
      address.addressLine2,
      address.landmark,
      address.city,
      address.state,
      address.postalCode,
      address.country,
      address.phone,
    ].filter(Boolean);

    return (
      <div className="page-wrap phonepe-status-page">
        <div className="breadcrumbs">
          <Link to="/">Home</Link><span>/</span><Link to="/account/orders">Your orders</Link><span>/</span><span>Payment confirmed</span>
        </div>
        <main className="phonepe-confirmation-layout">
          <OrderConfirmationBlock
            orderNumber={order.orderNumber}
            customerName={order.customerName}
            email={order.customerEmail}
            lines={confirmationLines}
            subtotal={order.subtotal}
            discount={order.discountAmount}
            shipping={order.shippingAmount}
            codFee={order.codFee}
            platformFee={order.platformFee}
            total={order.totalAmount}
            currency={order.currency}
            address={confirmationAddress}
            delivery={{ status: order.orderStatus }}
            payment={{ method: 'PhonePe', status: String(order.paymentStatus || 'paid').replaceAll('_', ' ') }}
            confirmationMessage="PhonePe has verified your payment. Your receipt, order details, and delivery updates are below."
            isCancelled={order.orderStatus === 'cancelled'}
            onBuyAgain={buyAgain}
            onDownloadReceipt={() => downloadOrderSummary(order)}
            signedIn
          />
          <div className="payment-status-actions">
            <Link className="button button-outline" to={`/account/orders/${order._id}`}>
              View full order <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className="payment-history-link" to="/account/orders">Go to order history</Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="page-wrap phonepe-status-page">
      <div className="breadcrumbs">
        <Link to="/">Home</Link><span>/</span><Link to="/account/orders">Your orders</Link><span>/</span><span>Payment status</span>
      </div>
      <header className="payment-return-heading">
        <div>
          <h1>Payment update</h1>
          <p>We verify every payment directly with PhonePe.</p>
        </div>
        <span className="payment-provider-badge"><ShieldCheck size={16} aria-hidden="true" /> Secure PhonePe check</span>
      </header>
      <main className={`payment-return-layout${order ? ' has-order' : ''}`}>
        <section className={`payment-status-panel is-${viewState}`} aria-labelledby="payment-status-title">
          <div className="payment-status-topline">
            <PaymentStatusMark state={viewState} reduceMotion={reduceMotion} />
            <span className="payment-status-label" role="status" aria-live="polite">{stateCopy.label}</span>
          </div>
          <div className="payment-status-copy">
            <h2 id="payment-status-title">{stateCopy.title}</h2>
            <p>{stateCopy.description}</p>
          </div>

          {isActivelyChecking && (
            <div className="payment-activity" role="status" aria-live="polite">
              <span>{checking ? 'Contacting PhonePe securely' : 'Waiting for PhonePe to confirm'}</span>
              <div className="payment-activity-track" aria-hidden="true">
                <motion.span
                  initial={reduceMotion ? false : { x: '-110%' }}
                  animate={reduceMotion ? { x: 0 } : { x: ['-110%', '210%'] }}
                  transition={reduceMotion ? { duration: 0 } : { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                />
              </div>
            </div>
          )}

          {order && (
            <dl className="payment-order-facts">
              <div><dt>Order reference</dt><dd>{order.orderNumber}</dd></div>
              <div><dt>Order status</dt><dd>{String(order.orderStatus || 'pending').replaceAll('_', ' ')}</dd></div>
            </dl>
          )}

          {error && <p className="payment-status-error" role="alert">{error}</p>}

          <div className="payment-status-actions">
            {status === 'failed' && order?.orderStatus === 'pending_payment' && (
              <button className="button button-primary" type="button" onClick={() => void retryPayment()} disabled={retrying}>
                {retrying ? 'Preparing secure checkout…' : 'Retry payment'} <RotateCw size={16} aria-hidden="true" />
              </button>
            )}
            {((status === 'pending' && checksComplete) || (!result && checksComplete && paymentId)) && (
              <button className="button button-outline" type="button" onClick={() => void checkStatus()} disabled={checking}>
                {checking ? 'Checking…' : status === 'pending' ? 'Check status again' : 'Try status check again'} <RotateCw size={16} aria-hidden="true" />
              </button>
            )}
            {order?._id && (
              <Link className="button button-outline" to={`/account/orders/${order._id}`}>
                View order <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
            <Link className="payment-history-link" to="/account/orders">Go to order history</Link>
          </div>

          <p className="payment-secure-note"><ShieldCheck size={15} aria-hidden="true" /> Payment status is confirmed by our server with PhonePe.</p>
        </section>

        {order && (
          <aside className="payment-order-summary" aria-labelledby="payment-order-title">
            <div className="payment-order-summary-heading">
              <div>
                <h2 id="payment-order-title">Order details</h2>
                <p>{order.orderNumber}</p>
              </div>
              <span className="payment-order-count">{order.items?.length || 0} {(order.items?.length || 0) === 1 ? 'item' : 'items'}</span>
            </div>
            <ul className="payment-order-items">
              {(order.items || []).map((item, index) => (
                <li key={item._id || `${item.productName || item.name}-${index}`}>
                  <span className="payment-order-image">
                    {item.image
                      ? <img src={item.image} alt="" loading="lazy" />
                      : <Package size={20} aria-hidden="true" />}
                  </span>
                  <span className="payment-order-item-copy">
                    <strong>{item.productName || item.name || 'Order item'}</strong>
                    <span>{item.variantName || item.variant || 'Standard'} · Qty {item.quantity}</span>
                  </span>
                  <strong className="payment-order-line-total">{formatPrice(item.lineTotal ?? Number(item.unitPrice || 0) * Number(item.quantity || 0), order.currency)}</strong>
                </li>
              ))}
            </ul>
            <div className="payment-order-total">
              <span>Order total</span>
              <strong>{formatPrice(order.totalAmount, order.currency)}</strong>
            </div>
            <p className="payment-order-footnote">The total shown is from your saved order.</p>
          </aside>
        )}
      </main>
    </div>
  );
}
