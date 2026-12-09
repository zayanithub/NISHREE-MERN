import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Gift, Plus, Save, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { adminApi } from '../adminApi';
import { validateWelcomeOfferImageSelection } from '../welcomeOfferImageValidation';
import './AdminWelcomeOfferPage.css';

const EMPTY_OFFER = {
  enabled: false,
  openAfterMs: 5000,
  scrollTriggerEnabled: true,
  scrollDepthPercent: 30,
  secondPageTriggerEnabled: true,
  exitIntentTriggerEnabled: true,
  frequencyDays: 7,
  firstTimeBuyersOnly: true,
  title: 'A little welcome, from us',
  description: 'Join our list and choose a first-order offer.',
  image: '/homepage-images/hero-traditional-portrait.webp',
  perks: [],
  revision: 1,
};

const isCouponAvailable = (coupon, now) => (
  coupon.isActive
  && new Date(coupon.startsAt).getTime() <= now
  && new Date(coupon.expiresAt).getTime() > now
  && (coupon.usageLimit == null || coupon.usageCount < coupon.usageLimit)
);

const normalizedOffer = (value = {}) => ({
  ...EMPTY_OFFER,
  ...value,
  openAfterMs: Number.isInteger(value.openAfterMs) && value.openAfterMs >= 1000 ? value.openAfterMs : 5000,
  perks: Array.isArray(value.perks) ? value.perks.map((perk) => ({
    couponId: String(perk.couponId || ''),
    title: perk.title || '',
    detail: perk.detail || '',
  })) : [],
});

export default function AdminWelcomeOfferPage() {
  const [offer, setOffer] = useState(EMPTY_OFFER);
  const [savedOffer, setSavedOffer] = useState(EMPTY_OFFER);
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [imageUploadError, setImageUploadError] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imagePreview, setImagePreview] = useState('');
  const imagePreviewUrl = useRef(null);
  const [retryKey, setRetryKey] = useState(0);
  const [now] = useState(() => Date.now());

  useEffect(() => () => {
    if (imagePreviewUrl.current) URL.revokeObjectURL(imagePreviewUrl.current);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      adminApi.settings(),
      adminApi.coupons({ page: 1, limit: 100 }),
    ])
      .then(([settings, couponResult]) => {
        if (!active) return;
        const nextOffer = normalizedOffer(settings.welcomeOfferModal);
        setOffer(nextOffer);
        setSavedOffer(nextOffer);
        setCoupons(couponResult.coupons || []);
        setLoadError('');
      })
      .catch((error) => {
        if (active) setLoadError(error.response?.data?.message || 'Welcome offer settings could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [retryKey]);

  const activeCoupons = useMemo(() => coupons.filter((coupon) => isCouponAvailable(coupon, now)), [coupons, now]);
  const availablePerkCount = offer.perks.filter((perk) => activeCoupons.some((coupon) => String(coupon._id) === perk.couponId)).length;
  const isPublished = offer.enabled && availablePerkCount > 0;
  const dirty = JSON.stringify(offer) !== JSON.stringify(savedOffer);
  const updateOffer = (field, value) => setOffer((current) => ({ ...current, [field]: value }));

  const uploadImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      await validateWelcomeOfferImageSelection(file);
    } catch (error) {
      setImageUploadError(error.message);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    if (imagePreviewUrl.current) URL.revokeObjectURL(imagePreviewUrl.current);
    imagePreviewUrl.current = objectUrl;
    setImagePreview(objectUrl);
    setImageUploadError('');
    setUploadingImage(true);
    try {
      const result = await adminApi.uploadWelcomeOfferImage(file);
      if (!result?.image) throw new Error('The server did not return the uploaded image.');
      URL.revokeObjectURL(objectUrl);
      imagePreviewUrl.current = null;
      setImagePreview(result.image);
      setOffer((current) => ({ ...current, image: result.image }));
      setSavedOffer((current) => ({ ...current, image: result.image }));
      if (result.cleanupWarning) toast.warning(result.cleanupWarning);
      else toast.success('Welcome image uploaded.');
    } catch (error) {
      URL.revokeObjectURL(objectUrl);
      imagePreviewUrl.current = null;
      setImagePreview('');
      const message = error.response?.data?.message
        || (error.code === 'ERR_NETWORK' ? 'Could not reach the image service. Check your connection and try again.' : error.message)
        || 'Welcome image could not be uploaded.';
      setImageUploadError(message);
      toast.error(message);
    } finally {
      setUploadingImage(false);
    }
  };

  const retryLoad = () => {
    setLoading(true);
    setLoadError('');
    setRetryKey((current) => current + 1);
  };

  const addPerk = () => {
    if (offer.perks.length >= 3) return;
    setOffer((current) => ({
      ...current,
      perks: [...current.perks, { couponId: '', title: '', detail: '' }],
    }));
  };

  const updatePerk = (index, field, value) => {
    setOffer((current) => ({
      ...current,
      perks: current.perks.map((perk, perkIndex) => (
        perkIndex === index ? { ...perk, [field]: value } : perk
      )),
    }));
  };

  const removePerk = (index) => {
    setOffer((current) => ({
      ...current,
      perks: current.perks.filter((_, perkIndex) => perkIndex !== index),
    }));
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setSaveError('');
    try {
      const settings = await adminApi.updateSettings({
        welcomeOfferModal: {
          enabled: offer.enabled,
          openAfterMs: offer.openAfterMs,
          scrollTriggerEnabled: offer.scrollTriggerEnabled,
          scrollDepthPercent: offer.scrollDepthPercent,
          secondPageTriggerEnabled: offer.secondPageTriggerEnabled,
          exitIntentTriggerEnabled: offer.exitIntentTriggerEnabled,
          frequencyDays: offer.frequencyDays,
          firstTimeBuyersOnly: offer.firstTimeBuyersOnly,
          title: offer.title.trim(),
          description: offer.description.trim(),
          image: offer.image.trim(),
          perks: offer.perks.map((perk) => ({
            couponId: perk.couponId,
            title: perk.title.trim(),
            detail: perk.detail.trim(),
          })),
        },
      });
      if (!settings?.welcomeOfferModal) throw new Error('The backend did not return the saved welcome offer settings.');
      const nextOffer = normalizedOffer(settings.welcomeOfferModal);
      setOffer(nextOffer);
      setSavedOffer(nextOffer);
      window.dispatchEvent(new CustomEvent('nishree:store-settings-updated', { detail: { settings } }));
      toast.success(nextOffer.enabled ? 'Welcome offer published.' : 'Welcome offer saved as a draft.');
    } catch (error) {
      const message = error.response?.data?.message || error.message || 'Welcome offer could not be saved.';
      setSaveError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-page admin-welcome-offer-page">
      <header className="admin-page-heading">
        <div>
          <h1>Welcome offer</h1>
          <p>Set the first-visit offer, upload its image, choose live coupons, and preview the modal before publishing.</p>
        </div>
        <span className={`welcome-admin-status${isPublished ? ' is-live' : ''}${offer.enabled && !isPublished ? ' is-warning' : ''}`}>
          {isPublished ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
          {isPublished ? 'Published' : offer.enabled ? 'Coupon unavailable' : 'Draft'}
        </span>
      </header>

      {saveError && <p className="admin-inline-error" role="alert">{saveError}</p>}

      {loading ? (
        <div className="admin-empty-state" role="status">Loading welcome offer settings…</div>
      ) : loadError ? (
        <div className="welcome-admin-load-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="admin-button-secondary" onClick={retryLoad}>Try again</button>
        </div>
      ) : (
        <div className="welcome-admin-workspace">
          <form className="admin-panel admin-settings-form welcome-admin-form" onSubmit={save}>
            <div className="admin-settings-heading">
              <div><h2>Offer details</h2><span>Changes appear after you save and publish.</span></div>
              <label className="welcome-admin-toggle">
                <input
                  type="checkbox"
                  checked={offer.enabled}
                  onChange={(event) => updateOffer('enabled', event.target.checked)}
                />
                <span>{offer.enabled ? 'Published' : 'Keep as draft'}</span>
              </label>
            </div>

            <div className="admin-form-grid">
              <label className="admin-field-wide">
                Modal title
                <input name="title" value={offer.title} onChange={(event) => updateOffer('title', event.target.value)} maxLength={90} required={offer.enabled} />
              </label>
              <label className="admin-field-wide">
                Description
                <textarea name="description" value={offer.description} onChange={(event) => updateOffer('description', event.target.value)} maxLength={240} rows={3} required={offer.enabled} />
              </label>
              <div className="admin-field-wide welcome-admin-image-field">
                <label htmlFor="welcome-offer-image">Welcome image</label>
                <input
                  id="welcome-offer-image"
                  name="welcomeOfferImage"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={uploadImage}
                  disabled={uploadingImage}
                  aria-describedby={`welcome-offer-image-help${imageUploadError ? ' welcome-offer-image-error' : ''}`}
                  aria-invalid={imageUploadError ? true : undefined}
                  aria-busy={uploadingImage || undefined}
                />
                <small id="welcome-offer-image-help">JPG, PNG, or WebP up to 5 MB. Uploading replaces the current welcome image immediately.</small>
                {uploadingImage && <small role="status">Uploading welcome image…</small>}
                {imageUploadError && <small id="welcome-offer-image-error" className="welcome-admin-image-error" role="alert">{imageUploadError}</small>}
              </div>

              <fieldset className="admin-field-wide welcome-admin-rules">
                <legend>Display strategy</legend>
                <div className="welcome-admin-rule-grid">
                  <label>
                    Delay before showing (seconds)
                    <input
                      name="welcomeOfferDelaySeconds"
                      type="number"
                      min="1"
                      max="120"
                      step="1"
                      value={Math.round(offer.openAfterMs / 1000)}
                      onChange={(event) => updateOffer('openAfterMs', Number(event.target.value) * 1000)}
                    />
                  </label>
                  <label>
                    Scroll depth (%)
                    <input
                      name="welcomeOfferScrollDepth"
                      type="number"
                      min="1"
                      max="100"
                      step="1"
                      value={offer.scrollDepthPercent}
                      onChange={(event) => updateOffer('scrollDepthPercent', Number(event.target.value))}
                      disabled={!offer.scrollTriggerEnabled}
                    />
                  </label>
                  <label>
                    Suppress after closing (days)
                    <input
                      name="welcomeOfferFrequencyDays"
                      type="number"
                      min="1"
                      max="365"
                      step="1"
                      value={offer.frequencyDays}
                      onChange={(event) => updateOffer('frequencyDays', Number(event.target.value))}
                    />
                  </label>
                </div>
                <div className="welcome-admin-trigger-options">
                  <label><input type="checkbox" checked={offer.scrollTriggerEnabled} onChange={(event) => updateOffer('scrollTriggerEnabled', event.target.checked)} /><span>Trigger after the selected scroll depth</span></label>
                  <label><input type="checkbox" checked={offer.secondPageTriggerEnabled} onChange={(event) => updateOffer('secondPageTriggerEnabled', event.target.checked)} /><span>Trigger when a visitor reaches a second page</span></label>
                  <label><input type="checkbox" checked={offer.exitIntentTriggerEnabled} onChange={(event) => updateOffer('exitIntentTriggerEnabled', event.target.checked)} /><span>Trigger on desktop exit intent</span></label>
                  <label><input type="checkbox" checked={offer.firstTimeBuyersOnly} onChange={(event) => updateOffer('firstTimeBuyersOnly', event.target.checked)} /><span>Suppress for previous purchasers</span></label>
                </div>
                <small>The first eligible trigger wins. Visitors who close the offer won’t see it again until the selected frequency period ends.</small>
              </fieldset>

              <div className="admin-field-wide welcome-admin-perks-heading">
                <div><h3>Offer choices</h3><p>Only current, active coupons can be published.</p></div>
                <Link to="/admin/coupons">Manage coupons</Link>
              </div>

              {offer.perks.map((perk, index) => {
                const hasCoupon = activeCoupons.some((coupon) => String(coupon._id) === perk.couponId);
                return (
                  <fieldset className="admin-field-wide welcome-admin-perk" key={`${index}-${perk.couponId}`}>
                    <legend>Choice {index + 1}</legend>
                    <button className="welcome-admin-remove" type="button" aria-label={`Remove offer choice ${index + 1}`} onClick={() => removePerk(index)}>
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                    <div className="admin-form-grid">
                      <label>
                        Coupon
                        <select name={`perks[${index}].couponId`} value={perk.couponId} onChange={(event) => updatePerk(index, 'couponId', event.target.value)} required={offer.enabled}>
                          <option value="">Choose an active coupon</option>
                          {perk.couponId && !hasCoupon && <option value={perk.couponId}>Selected coupon is no longer available</option>}
                          {activeCoupons.map((coupon) => <option key={coupon._id} value={String(coupon._id)}>{coupon.code} — {coupon.description || `${coupon.discountValue}${coupon.discountType === 'percentage' ? '%' : ' INR'} off`}</option>)}
                        </select>
                      </label>
                      <label>
                        Offer title
                        <input name={`perks[${index}].title`} value={perk.title} onChange={(event) => updatePerk(index, 'title', event.target.value)} maxLength={60} required={offer.enabled} placeholder="e.g. A little something for you" />
                      </label>
                      <label className="admin-field-wide">
                        Short detail
                        <input name={`perks[${index}].detail`} value={perk.detail} onChange={(event) => updatePerk(index, 'detail', event.target.value)} maxLength={100} required={offer.enabled} placeholder="Explain what the customer receives" />
                      </label>
                    </div>
                  </fieldset>
                );
              })}

              <div className="admin-field-wide welcome-admin-add-row">
                {activeCoupons.length === 0 && <p>No active coupons are available. <Link to="/admin/coupons">Create or activate a coupon</Link> before publishing an offer.</p>}
                <button type="button" className="admin-button-secondary" onClick={addPerk} disabled={offer.perks.length >= 3}>
                  <Plus size={15} aria-hidden="true" /> Add offer choice
                </button>
                <span>{offer.perks.length} of 3 choices</span>
              </div>
              <div className="admin-field-wide welcome-admin-save-row">
                <button className="admin-button-primary" type="submit" disabled={saving || uploadingImage || !dirty}>
                  {saving ? <Gift size={15} className="welcome-admin-saving" /> : <Save size={15} />}
                  {saving ? 'Saving…' : offer.enabled ? 'Save and publish' : 'Save draft'}
                </button>
                {dirty && <span>Unsaved changes</span>}
              </div>
            </div>
          </form>

          <section className="admin-panel welcome-admin-preview" aria-labelledby="welcome-admin-preview-title">
            <div className="admin-panel-heading">
              <div><h2 id="welcome-admin-preview-title">Storefront preview</h2><span>Shown immediately after the storefront is ready.</span></div>
              <span className="welcome-admin-preview-label"><Eye size={14} aria-hidden="true" /> Preview</span>
            </div>
            <div className="welcome-admin-preview-card">
              <img src={imagePreview || offer.image} alt="Welcome offer image preview" width="800" height="1000" />
              <div className="welcome-admin-preview-copy">
                <span>NISHREE ATTIRE</span>
                <h3>{offer.title || 'Your welcome message'}</h3>
                <p>{offer.description || 'Your offer details will appear here.'}</p>
                <strong>Choose your welcome offer</strong>
                {offer.perks.length ? offer.perks.map((perk, index) => (
                  <div className="welcome-admin-preview-perk" key={`${index}-${perk.couponId}`}>
                    <span>{perk.title || `Offer choice ${index + 1}`}</span>
                    <small>{perk.detail || 'Offer details'}</small>
                  </div>
                )) : <p className="welcome-admin-preview-empty">Add an active coupon to show offer choices.</p>}
                <span className="welcome-admin-preview-button">Claim this offer</span>
              </div>
            </div>
            <p className="welcome-admin-preview-note">Coupon codes stay hidden until a visitor gives consent and claims an offer.</p>
          </section>
        </div>
      )}
    </div>
  );
}
