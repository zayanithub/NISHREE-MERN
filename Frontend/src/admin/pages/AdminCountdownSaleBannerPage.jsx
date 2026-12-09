import { useEffect, useState } from 'react';
import { Check, Clock3, Eye, EyeOff, Info, Save } from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '../adminApi';
import CountdownSaleBanner from '../../components/CountdownSaleBanner';
import './AdminCountdownSaleBannerPage.css';

const EMPTY_BANNER = {
  enabled: false,
  title: '',
  message: '',
  endsAt: '',
  endedMessage: 'This offer has ended.',
  code: '',
  actionLabel: '',
  actionHref: '',
};

const BANNER_BACKEND_UNAVAILABLE = 'The connected backend does not support countdown sale banners yet. Restart or update the backend, then try again.';

const toLocalDateTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

const toIsoDateTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : '';
};

const fromSettings = (value = {}) => ({
  ...EMPTY_BANNER,
  ...value,
  endsAt: toLocalDateTime(value.endsAt),
});

export default function AdminCountdownSaleBannerPage() {
  const [banner, setBanner] = useState(EMPTY_BANNER);
  const [savedBanner, setSavedBanner] = useState(EMPTY_BANNER);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    adminApi.settings()
      .then((settings) => {
        if (!active) return;
        if (!settings?.countdownSaleBanner || typeof settings.countdownSaleBanner !== 'object') {
          throw new Error(BANNER_BACKEND_UNAVAILABLE);
        }
        const next = fromSettings(settings.countdownSaleBanner);
        setBanner(next);
        setSavedBanner(next);
        setLoadError('');
      })
      .catch((error) => {
        if (active) setLoadError(error.response?.data?.message || error.message || 'The sale banner settings could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [retryKey]);

  const dirty = JSON.stringify(banner) !== JSON.stringify(savedBanner);
  const updateField = (field, value) => setBanner((current) => ({ ...current, [field]: value }));
  const retryLoad = () => {
    setLoading(true);
    setLoadError('');
    setRetryKey((current) => current + 1);
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setSaveError('');
    const payload = {
      ...banner,
      code: banner.code.trim().toUpperCase(),
      endsAt: toIsoDateTime(banner.endsAt),
    };
    try {
      const settings = await adminApi.updateSettings({ countdownSaleBanner: payload });
      if (!settings?.countdownSaleBanner || typeof settings.countdownSaleBanner !== 'object') {
        throw new Error(BANNER_BACKEND_UNAVAILABLE);
      }
      const next = fromSettings(settings.countdownSaleBanner);
      setBanner(next);
      setSavedBanner(next);
      window.dispatchEvent(new CustomEvent('nishree:store-settings-updated', { detail: { settings } }));
      toast.success(payload.enabled ? 'Sale banner published.' : 'Sale banner settings saved as a draft.');
    } catch (error) {
      const message = error.response?.data?.message || error.message || 'The sale banner could not be saved.';
      setSaveError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const previewBanner = {
    ...banner,
    title: banner.title || 'Your sale title',
    message: banner.message || 'Your promotional message will appear here.',
    endsAt: toIsoDateTime(banner.endsAt),
    code: banner.code.trim().toUpperCase(),
  };
  const previewAction = previewBanner.actionHref && previewBanner.actionLabel;

  return (
    <div className="admin-page admin-countdown-banner-page">
      <header className="admin-page-heading">
        <div>
          <span className="eyebrow"><Clock3 size={13} aria-hidden="true" /> STOREFRONT PROMOTION</span>
          <h1>Countdown sale banner</h1>
          <p>Publish a timed offer above the existing announcement bar and manage its details here.</p>
        </div>
        <span className={`countdown-admin-status${banner.enabled ? ' is-live' : ''}`}>
          {banner.enabled ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
          {banner.enabled ? 'Published' : 'Draft'}
        </span>
      </header>

      {saveError && <p className="admin-inline-error" role="alert">{saveError}</p>}

      {loading ? (
        <div className="admin-empty-state" role="status">Loading sale banner settings…</div>
      ) : loadError ? (
        <div className="countdown-admin-load-error" role="alert">
          <Info size={18} aria-hidden="true" />
          <span>{loadError}</span>
          <button type="button" className="admin-button-secondary" onClick={retryLoad}>Try again</button>
        </div>
      ) : (
        <div className="countdown-admin-workspace">
          <form className="admin-panel admin-settings-form countdown-admin-form" onSubmit={save}>
            <div className="admin-settings-heading">
              <div><h2>Offer details</h2><span>Changes appear on the storefront after saving.</span></div>
              <label className="countdown-admin-toggle">
                <input type="checkbox" checked={banner.enabled} onChange={(event) => updateField('enabled', event.target.checked)} />
                <span>{banner.enabled ? 'Publish banner' : 'Keep as draft'}</span>
              </label>
            </div>

            <div className="admin-form-grid">
              <label>
                Banner title
                <input value={banner.title} onChange={(event) => updateField('title', event.target.value)} maxLength={80} required={banner.enabled} placeholder="e.g. Festive edit" />
                <small>Up to 80 characters.</small>
              </label>
              <label>
                Offer end date and time
                <input type="datetime-local" value={banner.endsAt} onChange={(event) => updateField('endsAt', event.target.value)} required={banner.enabled} />
                <small>Uses your device’s local time; the storefront countdown is based on the saved instant.</small>
              </label>
              <label className="admin-field-wide">
                Message
                <input value={banner.message} onChange={(event) => updateField('message', event.target.value)} maxLength={180} required={banner.enabled} placeholder="Write the offer customers will see" />
                <small>Up to 180 characters.</small>
              </label>
              <label className="admin-field-wide">
                Message after the countdown ends
                <input value={banner.endedMessage} onChange={(event) => updateField('endedMessage', event.target.value)} maxLength={120} />
              </label>
              <label>
                Offer code
                <input value={banner.code} onChange={(event) => updateField('code', event.target.value)} maxLength={32} placeholder="Optional" autoCapitalize="characters" />
                <small>Customers can copy this code from the banner.</small>
              </label>
              <label>
                Button label
                <input value={banner.actionLabel} onChange={(event) => updateField('actionLabel', event.target.value)} maxLength={40} placeholder="e.g. Shop the edit" />
              </label>
              <label className="admin-field-wide">
                Button destination
                <input value={banner.actionHref} onChange={(event) => updateField('actionHref', event.target.value)} maxLength={500} placeholder="/shop or https://example.com" />
                <small>Use a storefront path or a secure HTTPS link. A button appears only when both button fields are filled.</small>
              </label>
              <div className="admin-field-wide countdown-admin-actions">
                <button className="admin-button-primary" type="submit" disabled={saving || !dirty}>
                  {saving ? <Clock3 size={15} className="countdown-admin-saving" /> : <Save size={15} />}
                  {saving ? 'Saving…' : banner.enabled ? 'Save and publish' : 'Save draft'}
                </button>
                {dirty && <span>Unsaved changes</span>}
              </div>
            </div>
          </form>

          <section className="admin-panel countdown-admin-preview" aria-labelledby="countdown-preview-heading">
            <div className="countdown-admin-preview-heading">
              <div><h2 id="countdown-preview-heading">Storefront preview</h2><p>Preview of the bar above your existing announcement strip.</p></div>
              <span><Eye size={14} aria-hidden="true" /> Preview</span>
            </div>
            <div className="countdown-admin-preview-frame">
              <CountdownSaleBanner
                {...previewBanner}
                preview
                dismissible={false}
                actionLabel={previewAction ? previewBanner.actionLabel : ''}
                actionHref={previewAction ? previewBanner.actionHref : ''}
              />
              <div className="countdown-admin-existing-bar">Existing announcement bar</div>
            </div>
            <p className="countdown-admin-note"><Check size={14} aria-hidden="true" /> The offer stops counting down at its saved end time and then shows your end message.</p>
          </section>
        </div>
      )}
    </div>
  );
}
