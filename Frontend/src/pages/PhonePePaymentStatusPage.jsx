import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Clock3, RotateCw, ShieldCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { paymentApi } from '../api/paymentApi';
import { normalizeApiError } from '../api/client';
import { formatPrice } from '../utils/format';
import './CheckoutPage.css';

const POLL_INTERVAL_MS = 3000;
const MAX_AUTOMATIC_CHECKS = 40;

export default function PhonePePaymentStatusPage() {
  const [searchParams] = useSearchParams();
  const paymentId = searchParams.get('paymentId') || '';
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [checksComplete, setChecksComplete] = useState(false);
  const [checking, setChecking] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const checks = useRef(0);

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
  const title = !result && error
    ? 'Payment status unavailable'
    : status === 'captured'
    ? 'Payment confirmed'
    : status === 'failed'
      ? 'Payment not completed'
      : 'Payment is processing';
  const description = !result && error
    ? 'We could not verify the payment right now. Your order is not marked paid unless PhonePe confirms it.'
    : status === 'captured'
    ? 'PhonePe confirmed your payment. Your order is ready to view.'
    : status === 'failed'
      ? 'PhonePe could not complete this payment. Your order is still saved and you can retry securely.'
      : 'We are checking the verified status with PhonePe. Please keep this page open while the result is pending.';

  return (
    <div className="page-wrap phonepe-status-page">
      <div className="breadcrumbs">
        <Link to="/">Home</Link><span>/</span><Link to="/account/orders">Your orders</Link><span>/</span><span>Payment status</span>
      </div>
      <section className="checkout-section phonepe-status-card" aria-live="polite">
        <span className="eyebrow">NISHREE ATTIRE · PHONEPE</span>
        <div className={`phonepe-status-icon phonepe-status-${status || 'pending'}`}>
          {status === 'captured'
            ? <Check size={24} />
            : status === 'failed'
              ? <X size={24} />
              : <Clock3 size={24} />}
        </div>
        <h1>{title}</h1>
        <p>{description}</p>
        {order && (
          <div className="phonepe-status-facts">
            <span>Order <strong>{order.orderNumber}</strong></span>
            <span>Amount <strong>{formatPrice(order.totalAmount, order.currency)}</strong></span>
            <span>Order payment <strong>{String(order.paymentStatus || 'pending').replaceAll('_', ' ')}</strong></span>
          </div>
        )}
        {error && <p className="field-error" role="alert">{error}</p>}
        {checking && !result && <p role="status">Verifying the payment with PhonePe…</p>}
        {status === 'pending' && checksComplete && (
          <p role="status">The payment is still pending. You can check again; do not make a second payment while PhonePe is processing this one.</p>
        )}
        {!result && checksComplete && paymentId && (
          <button className="button button-outline" type="button" onClick={() => void checkStatus()} disabled={checking}>
            {checking ? 'Checking…' : 'Try status check again'} <RotateCw size={15} />
          </button>
        )}
        <div className="phonepe-status-actions">
          {status === 'failed' && order?.orderStatus === 'pending_payment' && (
            <button className="button button-primary" type="button" onClick={() => void retryPayment()} disabled={retrying}>
              {retrying ? 'Preparing secure checkout…' : 'Retry payment'} <RotateCw size={15} />
            </button>
          )}
          {status === 'pending' && (
            <button className="button button-outline" type="button" onClick={() => void checkStatus()} disabled={checking}>
              {checking ? 'Checking…' : 'Check payment status'} <RotateCw size={15} />
            </button>
          )}
          {order?._id && (
            <Link className="button button-outline" to={`/account/orders/${order._id}`}>
              View order <ArrowRight size={15} />
            </Link>
          )}
          <Link className="text-link" to="/account/orders">Order history</Link>
        </div>
        <p className="secure-note"><ShieldCheck size={14} /> This page never treats redirect parameters as proof of payment.</p>
      </section>
    </div>
  );
}
