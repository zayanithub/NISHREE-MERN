import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Camera,
  Flower2,
  Headphones,
  Heart,
  ImagePlus,
  Mail,
  MapPin,
  Package,
  Phone,
  RefreshCw,
  SlidersHorizontal,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { authApi } from '../api/authApi';
import { customerApi } from '../api/customerApi';
import { normalizeApiError } from '../api/client';
import { useAuth } from '../auth/useAuth';
import { ErrorState } from '../components/States';
import { useWishlist } from '../wishlist/useWishlist';
import { formatDate, formatPrice } from '../utils/format';
import ResponsiveImage from '../components/ResponsiveImage';
import accountHeroImage from '../assets/Elegant Peach Saree Selfie Shoot.png';
import accountCampaignImage from '../assets/Serene Maroon Saree in Temple Glow.png';
import './AccountPage.css';

const readable = (value = '') => value.replaceAll('_', ' ');

function ProfileAvatar({ image, name, size = 'regular' }) {
  const [failedImage, setFailedImage] = useState('');
  const initials = name?.trim()?.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'N';

  return (
    <span className={`account-avatar account-avatar-${size}`}>
      {image && failedImage !== image
        ? <img src={image} alt="" decoding="async" onError={() => setFailedImage(image)} />
        : initials}
    </span>
  );
}

function LoadingSkeleton({ className = '' }) {
  return <span className={`account-skeleton ${className}`} aria-hidden="true" />;
}

function AccountOrderSkeleton() {
  return (
    <div className="account-order-skeleton-list" role="status" aria-label="Loading recent orders">
      {[0, 1, 2].map((item) => (
        <div className="account-order-skeleton" key={item}>
          <div className="account-order-skeleton-product">
            <span />
            <div className="account-order-skeleton-copy"><i /><i /><i /></div>
          </div>
          <div className="account-order-skeleton-status account-order-skeleton-payment"><i /></div>
          <div className="account-order-skeleton-status account-order-skeleton-delivery"><i /></div>
          <div className="account-order-skeleton-amount"><b /></div>
          <i className="account-order-skeleton-action" />
        </div>
      ))}
    </div>
  );
}

function statusTone(value = '', kind = 'delivery') {
  const status = String(value).trim().toLowerCase().replaceAll('_', ' ');
  if (['cancel', 'fail', 'declin'].some((term) => status.includes(term))) return 'is-error';
  if (kind === 'payment') {
    if (['paid', 'success', 'complete'].some((term) => status.includes(term))) return 'is-success';
    if (['pending', 'await'].some((term) => status.includes(term))) return 'is-warning';
    return 'is-neutral';
  }
  if (['delivered', 'complete', 'completed', 'success'].some((term) => status.includes(term))) return 'is-success';
  if (['pending', 'await'].some((term) => status.includes(term))) return 'is-warning';
  if (['ship', 'transit', 'out for delivery'].some((term) => status.includes(term))) return 'is-info';
  if (status.includes('process')) return 'is-processing';
  return 'is-neutral';
}

function OrderStatusBadge({ label, value, kind }) {
  const status = String(value || 'unknown').trim().toLowerCase().replaceAll('_', ' ');
  const paymentLabels = {
    paid: 'Successful', success: 'Successful', successful: 'Successful', complete: 'Successful', completed: 'Successful',
    'payment successful': 'Successful', pending: 'Pending', 'payment pending': 'Pending', failed: 'Failed', declined: 'Failed', 'payment failed': 'Failed',
  };
  const deliveryLabels = { 'out for delivery': 'Out for delivery', 'in transit': 'In transit' };
  const display = kind === 'payment'
    ? paymentLabels[status] || readable(status).replace(/\b\w/g, (letter) => letter.toUpperCase())
    : deliveryLabels[status] || readable(status).replace(/\b\w/g, (letter) => letter.toUpperCase());

  return (
    <span className={`account-order-status ${statusTone(status, kind)}`} aria-label={`${label}: ${display}`}>
      <i aria-hidden="true" />
      <span>{display}</span>
    </span>
  );
}

function ActivityStat({ label, value, icon: Icon, loading, error, note }) {
  return (
    <article className="account-stat-card">
      <span className="account-stat-icon"><Icon size={19} strokeWidth={1.7} aria-hidden="true" /></span>
      <div className="account-stat-copy">
        <strong>{loading ? <LoadingSkeleton className="account-skeleton-number" /> : error ? '—' : value}</strong>
        <span>{label}</span>
        {note && <small>{note}</small>}
      </div>
    </article>
  );
}

function QuickAccessCard({ to, icon: Icon, title, description }) {
  return (
    <Link to={to} className="account-quick-card">
      <span className="account-quick-icon"><Icon size={20} strokeWidth={1.65} aria-hidden="true" /></span>
      <span className="account-quick-copy"><strong>{title}</strong><small>{description}</small></span>
      <ArrowRight className="account-quick-arrow" size={17} strokeWidth={1.7} aria-hidden="true" />
    </Link>
  );
}

function EmptyOrders() {
  return (
    <div className="account-empty-orders">
      <span className="account-empty-icon"><Package size={23} strokeWidth={1.6} aria-hidden="true" /></span>
      <div>
        <strong>Your order story starts here.</strong>
        <p>When you place an order, its latest updates will appear here.</p>
      </div>
      <Link className="account-button account-button-primary" to="/shop">
        Explore Collection <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </div>
  );
}

function countFromPage(result, collectionKeys) {
  if (Number.isFinite(result?.pagination?.total)) return result.pagination.total;
  return collectionKeys.reduce((count, key) => count || (Array.isArray(result?.[key]) ? result[key].length : 0), 0);
}

export default function AccountPage() {
  const { user, updateUser } = useAuth();
  const { wishlist, loading: wishlistLoading, error: wishlistError } = useWishlist();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [overview, setOverview] = useState({ loading: true, orders: [], total: 0, error: '' });
  const [accountStats, setAccountStats] = useState({
    returns: { loading: true, value: 0, error: '' },
    reviews: { loading: true, value: 0, error: '' },
  });
  const inputRef = useRef(null);
  const previewUrlRef = useRef('');

  const loadOverview = useCallback(async () => {
    setOverview((current) => ({ ...current, loading: true, error: '' }));
    try {
      const [response, summary] = await Promise.all([
        customerApi.orders({ page: 1, limit: 3 }),
        customerApi.orderSummary(),
      ]);
      setOverview({ loading: false, orders: response.orders || [], total: summary.total, error: '' });
    } catch (error) {
      setOverview((current) => ({ ...current, loading: false, error: normalizeApiError(error).message }));
    }
  }, []);

  const loadAccountStats = useCallback(async () => {
    const [returnsResult, reviewsResult] = await Promise.allSettled([
      customerApi.returns({ page: 1, limit: 1 }),
      customerApi.reviews({ page: 1, limit: 1 }),
    ]);
    setAccountStats({
      returns: returnsResult.status === 'fulfilled'
        ? { loading: false, value: countFromPage(returnsResult.value, ['requests', 'returnRequests', 'returns', 'items']), error: '' }
        : { loading: false, value: 0, error: normalizeApiError(returnsResult.reason).message },
      reviews: reviewsResult.status === 'fulfilled'
        ? { loading: false, value: countFromPage(reviewsResult.value, ['reviews']), error: '' }
        : { loading: false, value: 0, error: normalizeApiError(reviewsResult.reason).message },
    });
  }, []);

  useEffect(() => {
    void loadOverview();
    void loadAccountStats();
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, [loadAccountStats, loadOverview]);

  const selectFile = (event) => {
    const next = event.target.files?.[0];
    if (!next) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(next.type)) {
      toast.error('Choose a JPG, PNG or WebP image.');
      event.target.value = '';
      return;
    }
    if (next.size > 2 * 1024 * 1024) {
      toast.error('Profile images must be 2 MB or smaller.');
      event.target.value = '';
      return;
    }
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = URL.createObjectURL(next);
    setPreview(previewUrlRef.current);
    setFile(next);
  };

  const clearSelectedFile = () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = '';
    setPreview('');
    setFile(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const saveImage = async () => {
    if (!file) return;
    const formData = new FormData();
    formData.append('profileImage', file);
    setBusy(true);
    try {
      const result = await authApi.updateProfileImage(formData);
      updateUser({ profileImage: result.profileImage?.url || '' });
      clearSelectedFile();
      toast.success('Profile photo updated.');
    } catch (error) {
      toast.error(normalizeApiError(error).message);
    } finally {
      setBusy(false);
    }
  };

  const removeImage = async () => {
    if (!user?.profileImage || !window.confirm('Remove your profile photo?')) return;
    setBusy(true);
    try {
      const result = await authApi.removeProfileImage();
      updateUser({ profileImage: result.profileImage?.url || '' });
      toast.success('Profile photo removed.');
    } catch (error) {
      toast.error(normalizeApiError(error).message);
    } finally {
      setBusy(false);
    }
  };

  const image = preview || user?.profileImage;
  const firstName = user?.name?.trim()?.split(/\s+/)[0];
  const wishlistCount = wishlist?.itemCount ?? wishlist?.products?.length ?? 0;
  const recentOrders = overview.orders.slice(0, 3);
  const quickAccessItems = [
    { to: '/account/wishlist', icon: Heart, title: 'My Wishlist', description: 'Keep your favourite pieces close.' },
    { to: '/account/addresses', icon: MapPin, title: 'Address Book', description: 'Manage your delivery destinations.' },
    { to: '/account/reviews', icon: Star, title: 'My Reviews', description: 'Share your experience with Nishree.' },
    { to: '/account/returns', icon: RefreshCw, title: 'Returns & Exchanges', description: 'Review your aftercare requests.' },
    { to: '/account/notifications', icon: Sparkles, title: 'Notifications', description: 'See order and account updates.' },
    { to: '/account/support', icon: Headphones, title: 'Support', description: 'Our team is ready to help.' },
  ];
  const statError = wishlistError || accountStats.returns.error || accountStats.reviews.error;

  return (
    <div className="page-wrap account-dashboard">
      <section className="account-welcome-card" id="account-profile" aria-labelledby="account-welcome-title">
        <ResponsiveImage
          className="account-welcome-art"
          src={accountHeroImage}
          responsiveKey="/assets/Elegant Peach Saree Selfie Shoot.png"
          alt="A model in a rich brown silk saree in a softly lit traditional atelier"
          fetchPriority="high"
          decoding="async"
          width="1672"
          height="941"
          sizes="(max-width: 760px) 100vw, (max-width: 1023px) 48vw, 40vw"
        />
        <div className="account-welcome-art-shade" aria-hidden="true" />
        <span className="account-welcome-ornament" aria-hidden="true"><SlidersHorizontal size={18} strokeWidth={1.6} /></span>
        <div className="account-welcome-copy">
          <span className="eyebrow"><span className="account-eyebrow-line" /> WELCOME BACK <span className="account-eyebrow-line" /></span>
          <h1 id="account-welcome-title">
            {firstName ? <><span>Welcome Back,</span><em>{firstName}!</em></> : <span>Welcome Back!</span>}
          </h1>
          <p>Continue your beautiful shopping journey with Nishree.</p>
          <div className="account-profile-details">
            <ProfileAvatar image={image} name={user?.name} size="large" />
            <div className="account-profile-identity">
              <strong>{user?.name || 'Your Nishree account'}</strong>
              <div className="account-profile-contact">
                {user?.email && <span><Mail size={13} aria-hidden="true" />{user.email}</span>}
                {user?.phone && <span><Phone size={13} aria-hidden="true" />{user.phone}</span>}
              </div>
            </div>
          </div>
          <div className="account-photo-editor" id="account-profile-photo">
            <input ref={inputRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={selectFile} aria-label="Choose profile image" />
            <div className="account-photo-actions" role="group" aria-label="Profile photo controls" aria-busy={busy}>
              <button type="button" className="account-photo-button" onClick={() => inputRef.current?.click()} disabled={busy}>
                <ImagePlus size={15} aria-hidden="true" /> {user?.profileImage ? 'Change photo' : 'Add photo'}
              </button>
              {file && <>
                <button type="button" className="account-photo-save" onClick={() => void saveImage()} disabled={busy}>
                  <Camera size={15} aria-hidden="true" /> {busy ? 'Saving…' : 'Save'}
                </button>
                <button type="button" className="account-photo-cancel" onClick={clearSelectedFile} disabled={busy} aria-label="Cancel photo change"><X size={16} aria-hidden="true" /></button>
              </>}
              {!file && user?.profileImage && (
                <button type="button" className="account-photo-cancel account-photo-remove" onClick={() => void removeImage()} disabled={busy} aria-label="Remove profile photo">
                  <Trash2 size={15} aria-hidden="true" />
                  <span>{busy ? 'Removing…' : 'Remove'}</span>
                </button>
              )}
            </div>
          </div>
          <div className="account-welcome-actions">
            <Link className="account-button account-button-primary" to="/shop">Explore Collection <ArrowRight size={16} aria-hidden="true" /></Link>
            <span className="account-welcome-signature"><Flower2 size={17} strokeWidth={1.6} aria-hidden="true" /><span>Tradition <i aria-hidden="true">·</i> Elegance <i aria-hidden="true">·</i> You</span></span>
          </div>
        </div>
      </section>

      <section className="account-activity" aria-labelledby="account-activity-title">
        <div className="account-section-heading">
          <div>
            <span className="eyebrow">YOUR NISHREE JOURNEY</span>
            <h2 id="account-activity-title">Account Overview</h2>
          </div>
        </div>
        <div className="account-stat-grid">
          <ActivityStat label="Total Orders" icon={ShoppingBag} value={overview.total} loading={overview.loading} error={overview.error} note="Orders placed" />
          <ActivityStat label="Wishlist Items" icon={Heart} value={wishlistCount} loading={wishlistLoading} error={wishlistError} note="Pieces saved" />
          <ActivityStat label="Returns" icon={RefreshCw} value={accountStats.returns.value} loading={accountStats.returns.loading} error={accountStats.returns.error} note="Requests made" />
          <ActivityStat label="Reviews" icon={Star} value={accountStats.reviews.value} loading={accountStats.reviews.loading} error={accountStats.reviews.error} note="Your ratings" />
        </div>
        {statError && <p className="account-data-note" role="alert">Some account totals could not be loaded. {statError}</p>}
      </section>

      <section className="account-recent-orders" aria-labelledby="recent-orders-title">
        <div className="account-section-heading account-orders-heading">
          <div>
            <span className="eyebrow">MY ORDERS</span>
            <h2 id="recent-orders-title">Your Orders</h2>
            <p className="account-section-description">Track and manage your orders easily.</p>
          </div>
          <Link className="account-text-link" to="/account/orders">View All Orders <ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
        {overview.loading ? <AccountOrderSkeleton /> : overview.error ? <ErrorState message={overview.error} onRetry={() => void loadOverview()} /> : recentOrders.length ? (
          <div className="account-recent-list">
            {recentOrders.map((order) => {
              const firstItem = order.items?.[0];
              const quantity = order.items?.reduce((total, item) => total + (Number(item.quantity) || 1), 0) || 0;
              return (
                <article className="account-recent-order" key={order._id}>
                    <div className="account-recent-order-product">
                      <Link to={`/account/orders/${order._id}`} className="account-recent-image" aria-label={`View ${order.orderNumber}`}>
                        {firstItem?.image
                          ? <ResponsiveImage src={firstItem.image} alt={firstItem?.productName || 'Ordered saree'} loading="lazy" decoding="async" width="68" height="82" sizes="68px" />
                          : <Package size={23} strokeWidth={1.6} aria-hidden="true" />}
                        {order.items?.length > 1 && <span>+{order.items.length - 1}</span>}
                      </Link>
                      <div className="account-recent-order-copy">
                        <span className="account-order-number">ORDER {order.orderNumber}</span>
                        <strong>{firstItem?.productName || 'Order contents'}</strong>
                        <span>{formatDate(order.createdAt)} <i aria-hidden="true">·</i> {quantity} {quantity === 1 ? 'item' : 'items'}</span>
                      </div>
                    </div>
                    <div className="account-order-status-cell">
                      <span className="account-order-status-heading">Payment</span>
                      <OrderStatusBadge label="Payment status" value={order.paymentStatus} kind="payment" />
                    </div>
                    <div className="account-order-status-cell">
                      <span className="account-order-status-heading">Delivery</span>
                      <OrderStatusBadge label="Delivery status" value={order.orderStatus} kind="delivery" />
                    </div>
                    <div className="account-recent-order-amount">
                      <span>Order total</span>
                      <strong>{formatPrice(order.totalAmount, order.currency)}</strong>
                    </div>
                    <Link className="account-track-link" to={`/account/orders/${order._id}`} aria-label={`View details and tracking for ${order.orderNumber}`}>
                      <span>View Details</span><ArrowRight size={15} strokeWidth={1.7} aria-hidden="true" />
                    </Link>
                </article>
              );
            })}
          </div>
        ) : <EmptyOrders />}
      </section>

      <section className="account-quick-access" aria-labelledby="account-quick-access-title">
        <div className="account-section-heading">
          <div>
            <span className="eyebrow">MANAGE YOUR ACCOUNT</span>
            <h2 id="account-quick-access-title">Quick Actions</h2>
          </div>
        </div>
        <div className="account-quick-grid">
          {quickAccessItems.map((item) => <QuickAccessCard key={item.title} {...item} />)}
        </div>
      </section>

      <section className="account-promo-banner" aria-label="Nishree editorial collection">
        <ResponsiveImage
          src={accountCampaignImage}
          responsiveKey="/assets/Serene Maroon Saree in Temple Glow.png"
          pictureClassName="account-promo-image"
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          width="1812"
          height="868"
          sizes="(max-width: 700px) 100vw, 60vw"
        />
        <div className="account-promo-overlay" aria-hidden="true" />
        <div className="account-promo-copy">
          <span><Sparkles size={14} aria-hidden="true" /> THE NISHREE EDIT</span>
          <h2>Made for moments<br />worth keeping.</h2>
          <p>Discover timeless drapes, chosen for the occasions that stay with you.</p>
          <Link to="/shop">Explore Collection <ArrowUpRight size={16} aria-hidden="true" /></Link>
        </div>
      </section>
    </div>
  );
}
