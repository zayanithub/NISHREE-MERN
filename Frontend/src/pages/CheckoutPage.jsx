import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { ArrowLeft, ArrowRight, Banknote, Check, Plus, ShieldCheck, Smartphone, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { customerApi } from '../api/customerApi';
import { api } from '../api/client';
import { paymentApi } from '../api/paymentApi';
import { normalizeApiError } from '../api/client';
import { useCart } from '../cart/useCart';
import { ErrorState, LoadingState } from '../components/States';
import { formatPrice, productImage } from '../utils/format';
import { calculateCheckoutBreakdown } from '../utils/indiaTax';
import { useDialogFocus } from '../hooks/useDialogFocus';
import './CheckoutPage.css';

const checkoutSchema = z.object({
  addressId: z.string().min(1, 'Choose a delivery address.'),
  useSeparateBilling: z.boolean(),
  billingAddressId: z.string().optional(),
  paymentMethod: z.enum(['phonepe', 'cod']),
  policiesAccepted: z.boolean().refine((accepted) => accepted, 'Please review and accept the store policies before placing your order.'),
  notes: z.string().trim().max(1000, 'Keep delivery notes under 1,000 characters.').optional(),
});
const addressSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter a full name.').max(100),
  phone: z.string().trim().min(7, 'Enter a valid phone number.').max(20),
  addressLine1: z.string().trim().min(3, 'Enter a street address.').max(200),
  addressLine2: z.string().trim().max(200).optional(),
  landmark: z.string().trim().max(150).optional(),
  city: z.string().trim().min(2, 'Enter a city.').max(100),
  state: z.string().trim().min(2, 'Enter a state.').max(100),
  postalCode: z.string().trim().min(4, 'Enter a valid postal code.').max(20),
  country: z.string().trim().min(2).max(80),
  addressType: z.enum(['home', 'work', 'other']),
  addressFor: z.enum(['shipping', 'billing', 'both']),
});

function AddressModal({ onClose, onCreated }) {
  const dialogRef = useRef(null);
  const [saving, setSaving] = useState(false);
  useDialogFocus(true, dialogRef, onClose);
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(addressSchema), defaultValues: { country: 'India', addressType: 'home', addressFor: 'both' } });
  const submit = async (values) => {
    setSaving(true);
    try {
      const address = await customerApi.createAddress(values);
      toast.success('Delivery address saved.');
      onCreated(address);
      onClose();
    } catch (error) { toast.error(normalizeApiError(error).message); }
    finally { setSaving(false); }
  };
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section ref={dialogRef} className="address-modal" role="dialog" aria-modal="true" aria-labelledby="address-modal-title"><header><div><span className="eyebrow">Where should we send it?</span><h2 id="address-modal-title">Add a delivery address</h2></div><button className="icon-button" type="button" aria-label="Close address form" onClick={onClose}><X size={18} /></button></header>
    <form className="address-form" onSubmit={handleSubmit(submit)} noValidate>
      <div className="form-two-columns"><label>Full name<input autoComplete="name" {...register('fullName')} />{errors.fullName && <span className="field-error">{errors.fullName.message}</span>}</label><label>Phone<input type="tel" autoComplete="tel" {...register('phone')} />{errors.phone && <span className="field-error">{errors.phone.message}</span>}</label></div>
      <label>Address line 1<input autoComplete="address-line1" {...register('addressLine1')} />{errors.addressLine1 && <span className="field-error">{errors.addressLine1.message}</span>}</label>
      <div className="form-two-columns"><label>Address line 2 <span className="optional-label">Optional</span><input autoComplete="address-line2" {...register('addressLine2')} /></label><label>Landmark <span className="optional-label">Optional</span><input {...register('landmark')} /></label></div>
      <div className="form-two-columns"><label>City<input autoComplete="address-level2" {...register('city')} />{errors.city && <span className="field-error">{errors.city.message}</span>}</label><label>State<input autoComplete="address-level1" {...register('state')} />{errors.state && <span className="field-error">{errors.state.message}</span>}</label></div>
      <div className="form-two-columns"><label>Postal code<input autoComplete="postal-code" {...register('postalCode')} />{errors.postalCode && <span className="field-error">{errors.postalCode.message}</span>}</label><label>Country<input autoComplete="country-name" {...register('country')} />{errors.country && <span className="field-error">{errors.country.message}</span>}</label></div>
      <div className="form-two-columns"><label>Address label<select {...register('addressType')}><option value="home">Home</option><option value="work">Work</option><option value="other">Other</option></select></label><label>Use this address for<select {...register('addressFor')}><option value="both">Shipping and billing</option><option value="shipping">Shipping only</option><option value="billing">Billing only</option></select></label></div>
      <button className="button button-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save address'} <ArrowRight size={15} /></button>
    </form>
  </section></div>;
}

export default function CheckoutPage() {
  const { cart, loading: cartLoading, error: cartError, refresh: refreshCart } = useCart();
  const [addresses, setAddresses] = useState([]);
  const [addressesLoading, setAddressesLoading] = useState(true);
  const [addressError, setAddressError] = useState('');
  const [addressModal, setAddressModal] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [coupon, setCoupon] = useState(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [taxSettings, setTaxSettings] = useState({ delivery: { localMin: 70, localMax: 80, interstateMin: 80, interstateMax: 100 }, codFee: 65, platformFeeRate: 3 });
  const [taxSettingsError, setTaxSettingsError] = useState('');
  const paymentIdempotencyKeys = useRef({});
  const navigate = useNavigate();
  const closeAddressModal = useCallback(() => setAddressModal(false), []);
  const { register, handleSubmit, setValue, getValues, control, formState: { errors } } = useForm({ resolver: zodResolver(checkoutSchema), defaultValues: { addressId: '', useSeparateBilling: false, billingAddressId: '', paymentMethod: 'phonepe', policiesAccepted: false, notes: '' } });
  const selectedAddress = useWatch({ control, name: 'addressId' });
  const useSeparateBilling = useWatch({ control, name: 'useSeparateBilling' });
  const selectedBillingAddress = useWatch({ control, name: 'billingAddressId' });
  const paymentMethod = useWatch({ control, name: 'paymentMethod' });
  const shippingAddresses = addresses.filter((address) => address.addressFor !== 'billing');
  const billingAddresses = addresses.filter((address) => address.addressFor !== 'shipping');
  const activeShippingAddress = shippingAddresses.find((address) => String(address._id) === selectedAddress);
  const hasShippingState = Boolean(activeShippingAddress?.state);
  const activeCoupon = coupon && Number(coupon.subtotal) === Number(cart?.subtotal) ? coupon : null;
  const discountedSubtotal = activeCoupon?.totalAmount ?? cart?.subtotal ?? 0;
  const priceBreakdown = calculateCheckoutBreakdown({
    taxableValue: discountedSubtotal,
    state: activeShippingAddress?.state,
    paymentMethod,
    localDeliveryMin: taxSettings.delivery?.localMin,
    localDeliveryMax: taxSettings.delivery?.localMax,
    interstateDeliveryMin: taxSettings.delivery?.interstateMin,
    interstateDeliveryMax: taxSettings.delivery?.interstateMax,
    codHandlingFee: taxSettings.codFee,
    platformFeeRate: taxSettings.platformFeeRate,
  });

  const loadAddresses = useCallback(async () => {
    setAddressesLoading(true);
    setAddressError('');
    try {
      const result = await customerApi.addresses();
      setAddresses(result || []);
      const availableShipping = (result || []).filter((address) => address.addressFor !== 'billing');
      const availableBilling = (result || []).filter((address) => address.addressFor !== 'shipping');
      if (availableShipping.length && !getValues('addressId')) setValue('addressId', String(availableShipping.find((item) => item.isDefault)?._id || availableShipping[0]._id));
      if (availableBilling.length && !getValues('billingAddressId')) setValue('billingAddressId', String(availableBilling.find((item) => item.isDefault)?._id || availableBilling[0]._id));
    } catch (error) { setAddressError(normalizeApiError(error).message); }
    finally { setAddressesLoading(false); }
  }, [getValues, setValue]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadAddresses(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAddresses]);
  useEffect(() => {
    let active = true;
    api.get('/tax-settings')
      .then(({ data }) => { if (active) setTaxSettings(data.taxSettings); })
      .catch((error) => {
        if (active) {
          setTaxSettingsError(normalizeApiError(error).message);
          console.error('Checkout tax settings could not be loaded:', error.message);
        }
      });
    return () => { active = false; };
  }, []);
  const addAddress = (address) => {
    setAddresses((current) => [...current, address]);
    if (address.addressFor !== 'billing') setValue('addressId', String(address._id));
    if (address.addressFor !== 'shipping') setValue('billingAddressId', String(address._id));
  };

  const applyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponBusy(true);
    try {
      const result = await customerApi.validateCoupon(couponCode.trim());
      setCoupon(result);
      toast.success('Coupon applied to your bag.');
    } catch (error) { setCoupon(null); toast.error(normalizeApiError(error).message); }
    finally { setCouponBusy(false); }
  };

  const handlePhonePe = async (order) => {
    const orderId = String(order._id);
    try {
      paymentIdempotencyKeys.current.phonepe ||= `phonepe-${orderId}-${crypto.randomUUID()}`;
      const initialized = await paymentApi.createPhonePeOrder(
        orderId,
        paymentIdempotencyKeys.current.phonepe,
      );
      if (!initialized.checkout?.redirectUrl) {
        throw new Error('PhonePe checkout could not be verified.');
      }
      toast.info('Taking you to PhonePe secure checkout…');
      window.location.assign(initialized.checkout.redirectUrl);
    } catch (error) {
      const message = normalizeApiError(error).message;
      toast.error(`Order ${order.orderNumber} was created, but PhonePe could not be started: ${message}`);
      navigate(`/account/orders/${orderId}`, { replace: true });
    }
  };

  const submit = async (values) => {
    if (!cart?.items?.length || !cart.canCheckout) {
      toast.error('Please review your bag availability before placing the order.');
      return;
    }
    if (values.useSeparateBilling && !values.billingAddressId) {
      toast.error('Choose a billing address or add one in your address book.');
      return;
    }
    setSubmitting(true);
    try {
      const order = await customerApi.createOrder({
        shippingAddressId: values.addressId,
        ...(values.useSeparateBilling ? { billingAddressId: values.billingAddressId } : {}),
        paymentMethod: values.paymentMethod,
        policiesAccepted: values.policiesAccepted,
        ...(activeCoupon?.code ? { couponCode: activeCoupon.code } : {}),
        ...(values.notes?.trim() ? { notes: values.notes.trim() } : {}),
      });
      await refreshCart();
      if (values.paymentMethod === 'cod') {
        toast.success('Your order has been placed.');
        navigate(`/account/orders/${order._id}?placed=1`, { replace: true });
      } else {
        await handlePhonePe(order);
      }
    } catch (error) { toast.error(normalizeApiError(error).message); }
    finally { setSubmitting(false); }
  };

  const checkoutSubmit = (event) => {
    event.preventDefault();
    void handleSubmit(submit)(event);
  };

  if (cartLoading || addressesLoading) return <div className="page-loading"><LoadingState label="Preparing your checkout…" /></div>;
  if (cartError) return <div className="page-wrap checkout-page checkout-error-page"><ErrorState message={cartError} onRetry={refreshCart} /><Link to="/bag" className="text-link">Return to your bag <ArrowRight size={15} /></Link></div>;
  if (!cart?.items?.length) return <div className="page-wrap checkout-page"><ErrorState message="Your bag is empty. Add a saree to continue to checkout." /><Link to="/bag" className="text-link">Review your bag <ArrowRight size={15} /></Link></div>;

  return <div className="page-wrap checkout-page"><div className="breadcrumbs"><Link to="/">Home</Link><span>/</span><Link to="/bag">Your bag</Link><span>/</span><span>Checkout</span></div>
    <div className="checkout-heading"><div className="checkout-heading-copy"><span className="eyebrow">A few final details</span><h1>Make it <em>yours.</em></h1><p>Choose your delivery and payment details. We’ll show every charge before you place your order.</p></div><div className="checkout-assurance"><ShieldCheck size={21} aria-hidden="true" /><span><strong>Thoughtful, transparent checkout</strong><small>Your final total is itemised before you place your order.</small></span></div></div>
    <form className="checkout-layout" onSubmit={checkoutSubmit} noValidate>
      <div className="checkout-fields">
        <section className="checkout-section"><div className="checkout-section-heading"><span>01</span><div><h2>Delivery address</h2><p>Choose where your order should arrive.</p></div><button type="button" className="text-link" onClick={() => setAddressModal(true)}><Plus size={15} /> Add address</button></div>
          {addressError ? <ErrorState message={addressError} onRetry={loadAddresses} /> : shippingAddresses.length ? <div className="address-options">{shippingAddresses.map((address) => <label className={`address-option${selectedAddress === String(address._id) ? ' is-selected' : ''}`} key={address._id}><input type="radio" value={address._id} {...register('addressId')} /><span className="address-check"><Check size={13} /></span><span className="address-copy"><strong>{address.fullName}</strong><span>{address.addressLine1}{address.addressLine2 ? `, ${address.addressLine2}` : ''}</span>{address.landmark && <span>{address.landmark}</span>}<span>{address.city}, {address.state} {address.postalCode}</span><span>{address.country} · {address.phone}</span></span><span className="address-type">{address.addressType || 'home'}{address.isDefault ? ' · default' : ''}</span></label>)}</div> : <div className="inline-empty"><p>You do not have a saved delivery address yet.</p><button className="button button-outline" type="button" onClick={() => setAddressModal(true)}><Plus size={15} /> Add delivery address</button></div>}
          {errors.addressId && <span className="field-error">{errors.addressId.message}</span>}
          <label className="separate-billing-toggle"><input type="checkbox" {...register('useSeparateBilling')} /><span>Use a different billing address</span></label>
          {useSeparateBilling && <div className="address-options billing-address-options">{billingAddresses.length ? billingAddresses.map((address) => <label className={`address-option${selectedBillingAddress === String(address._id) ? ' is-selected' : ''}`} key={address._id}><input type="radio" value={String(address._id)} {...register('billingAddressId')} /><span className="address-check"><Check size={13} /></span><span className="address-copy"><strong>{address.fullName}</strong><span>{address.addressLine1}</span><span>{address.city}, {address.state} {address.postalCode}</span><span>{address.country} · {address.phone}</span></span><span className="address-type">{address.addressType || 'home'}</span></label>) : <div className="inline-empty"><p>No billing addresses saved yet.</p><Link className="button button-outline" to="/account/addresses">Manage addresses <ArrowRight size={14} /></Link></div>}</div>}
        </section>
        <section className="checkout-section"><div className="checkout-section-heading"><span>02</span><div><h2>Payment</h2><p>Choose an available method.</p></div></div>
          <div className="payment-options">
            <label className="payment-option">
              <input type="radio" value="phonepe" {...register('paymentMethod')} />
              <span className="payment-mark"><Smartphone size={17} aria-hidden="true" /></span>
              <span className="payment-copy"><strong>Pay securely with PhonePe</strong><small>{taxSettings.platformFeeRate}% payment gateway / platform fee is included in the total.</small></span>
              <span className="payment-choice-indicator" aria-hidden="true"><Check size={13} /></span>
            </label>
            <label className="payment-option">
              <input type="radio" value="cod" {...register('paymentMethod')} />
              <span className="payment-mark"><Banknote size={17} aria-hidden="true" /></span>
              <span className="payment-copy"><strong>Cash on delivery</strong><small>Includes a {formatPrice(taxSettings.codFee)} COD handling fee; no prepaid gateway fee.</small></span>
              <span className="payment-choice-indicator" aria-hidden="true"><Check size={13} /></span>
            </label>
          </div>
        </section>
        <section className="checkout-section"><div className="checkout-section-heading"><span>03</span><div><h2>Delivery note</h2><p>Optional instructions for the store.</p></div></div><label className="notes-field"><span>Order note <span className="optional-label">Optional</span></span><textarea rows={3} maxLength={1000} {...register('notes')} placeholder="Add a short note for this order" />{errors.notes && <span className="field-error">{errors.notes.message}</span>}</label></section>
        <section className="checkout-section checkout-policy-section">
          <div className="checkout-section-heading"><span>04</span><div><h2>Store policies</h2><p>Please review the store terms before placing your order.</p></div></div>
          <p className="checkout-policy-links">
            {[
              ['Shipping policy', 'shipping'],
              ['Returns & exchanges', 'returns'],
              ['Refund policy', 'refunds'],
              ['Terms & conditions', 'terms'],
            ].map(([label, key], index) => (
              <span key={key}>
                {index > 0 && <span aria-hidden="true"> · </span>}
                <Link to={`/policies/${key}`} target="_blank" rel="noreferrer">{label}</Link>
              </span>
            ))}
          </p>
          <label className="policy-acceptance">
            <input type="checkbox" {...register('policiesAccepted')} aria-invalid={Boolean(errors.policiesAccepted)} aria-describedby={errors.policiesAccepted ? 'policy-acceptance-error' : undefined} />
            <span>I have reviewed and agree to the store policies linked above.</span>
          </label>
          {errors.policiesAccepted && <span id="policy-acceptance-error" className="field-error" role="alert">{errors.policiesAccepted.message}</span>}
        </section>
      </div>
      <aside className="checkout-summary" aria-labelledby="checkout-summary-title"><div className="checkout-summary-title-row"><span className="eyebrow">Your selection</span><span className="checkout-item-count">{cart.itemCount} {cart.itemCount === 1 ? 'piece' : 'pieces'}</span></div><h2 id="checkout-summary-title">Order summary</h2><div className="checkout-items">{cart.items.map((item) => <div className="checkout-item" key={item._id}><div className="checkout-item-image">{(item.variant?.image?.url || productImage(item.product)) && <img src={item.variant?.image?.url || productImage(item.product)} alt="" loading="lazy" decoding="async" width="74" height="90" />}<span>{item.quantity}</span></div><div><strong>{item.product?.name}</strong>{item.variant?.name && <small>{item.variant.name}</small>}</div><span>{formatPrice(item.lineTotal, item.product?.currency)}</span></div>)}</div>
        <div className="coupon-form"><label htmlFor="coupon-code">Have a coupon?</label><div><input id="coupon-code" value={couponCode} onChange={(event) => setCouponCode(event.target.value)} placeholder="Enter code" autoComplete="off" maxLength={50} disabled={Boolean(activeCoupon)} /><button className="button button-outline" type="button" disabled={couponBusy || (!activeCoupon && !couponCode.trim())} onClick={activeCoupon ? () => { setCoupon(null); toast.info('Coupon removed.'); } : () => void applyCoupon()}>{couponBusy ? 'Checking…' : activeCoupon ? 'Remove' : 'Apply'}</button></div>{activeCoupon && <p className="coupon-success"><Check size={14} /> {activeCoupon.code} applied · {formatPrice(activeCoupon.discountAmount)} off</p>}</div>
        <div className="summary-line"><span>Product base rate</span><strong>{formatPrice(cart.subtotal)}</strong></div>{activeCoupon && <div className="summary-line discount-line"><span>Coupon · {activeCoupon.code}</span><strong>−{formatPrice(activeCoupon.discountAmount)}</strong></div>}<div className="summary-line"><span>Taxable value</span><strong>{formatPrice(priceBreakdown.taxableValue)}</strong></div>{hasShippingState ? (priceBreakdown.local ? <><div className="summary-line summary-subline"><span>CGST 2.5%</span><strong>{formatPrice(priceBreakdown.cgst)}</strong></div><div className="summary-line summary-subline"><span>SGST 2.5%</span><strong>{formatPrice(priceBreakdown.sgst)}</strong></div></> : <div className="summary-line summary-subline"><span>IGST 5%</span><strong>{formatPrice(priceBreakdown.igst)}</strong></div>) : <div className="summary-line"><span>GST · estimate</span><strong>{formatPrice(priceBreakdown.cgst + priceBreakdown.sgst + priceBreakdown.igst)}</strong></div>}<div className="summary-line"><span>Delivery Fee · {hasShippingState ? (priceBreakdown.local ? 'All over Tamil Nadu' : 'Other states') : 'estimate'}</span><strong>{formatPrice(priceBreakdown.shipping)}</strong></div>{priceBreakdown.platformFee > 0 && <div className="summary-line"><span>Payment gateway / platform fee · {taxSettings.platformFeeRate}%</span><strong>{formatPrice(priceBreakdown.platformFee)}</strong></div>}{priceBreakdown.codFee > 0 && <div className="summary-line"><span>Cash on delivery handling</span><strong>{formatPrice(priceBreakdown.codFee)}</strong></div>}{taxSettingsError && <p className="summary-alert">Tax settings could not be refreshed; defaults are shown. {taxSettingsError}</p>}<p className="checkout-total-note">GST is calculated on the discounted product value. Delivery and handling fees are shown separately; the server recalculates and confirms the final order total.</p><div className="summary-line checkout-total"><span>Order total</span><strong>{formatPrice(priceBreakdown.total)}</strong></div>
        {!cart.canCheckout && <p className="summary-alert">One or more items need your attention before checkout.</p>}
        <button className="button button-primary checkout-submit" type="submit" disabled={submitting || !cart.canCheckout || !shippingAddresses.length} aria-busy={submitting}>{submitting ? 'Preparing secure checkout…' : 'Place order'}<ArrowRight size={16} /></button><p className="secure-note"><ShieldCheck size={14} /> Payment is only marked successful after server verification.</p><Link className="text-link summary-back" to="/bag"><ArrowLeft size={14} /> Return to your bag</Link>
      </aside>
    </form>
    {addressModal && <AddressModal onClose={closeAddressModal} onCreated={addAddress} />}
  </div>;
}
