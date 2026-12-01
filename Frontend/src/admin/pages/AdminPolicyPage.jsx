import { useEffect, useState } from 'react';
import {
  ChevronRight,
  CheckCircle2,
  Clock3,
  Eye,
  EyeOff,
  FileText,
  Info,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import { adminApi } from '../adminApi';
import './AdminPolicyPage.css';

const sections = [
  {
    key: 'terms',
    title: 'Terms and conditions',
    description: 'The terms customers agree to when shopping.',
    icon: FileText,
  },
  {
    key: 'privacy',
    title: 'Privacy policy',
    description: 'How customer information is handled.',
    icon: ShieldCheck,
  },
  {
    key: 'returns',
    title: 'Return and refund policy',
    description: 'Returns, exchanges, refunds, and eligibility.',
    icon: RotateCcw,
  },
  {
    key: 'shipping',
    title: 'Shipping and delivery policy',
    description: 'Processing, dispatch, and delivery expectations.',
    icon: Truck,
  },
];

const emptyPolicies = () => Object.fromEntries(
  sections.map(({ key }) => [key, { content: '', isPublished: false }]),
);

const normalizePolicies = (settingsPolicies = {}) => ({
  ...emptyPolicies(),
  ...settingsPolicies,
});

const getWordCount = (content = '') => content.trim().split(/\s+/).filter(Boolean).length;

const getPolicyDirty = (policies, savedPolicies, key) => (
  policies[key]?.content !== savedPolicies[key]?.content
  || Boolean(policies[key]?.isPublished) !== Boolean(savedPolicies[key]?.isPublished)
);

const PolicyMetric = ({ icon: Icon, label, value, note, variant = '' }) => (
  <article className={`policy-metric${variant ? ` ${variant}` : ''}`}>
    <span className="policy-metric-icon"><Icon size={17} aria-hidden="true" /></span>
    <div>
      <small>{label}</small>
      <strong>{value}</strong>
      <span>{note}</span>
    </div>
  </article>
);

export default function AdminPolicyPage() {
  const [policies, setPolicies] = useState(emptyPolicies);
  const [savedPolicies, setSavedPolicies] = useState(emptyPolicies);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [selectedKey, setSelectedKey] = useState(sections[0].key);

  useEffect(() => {
    let active = true;
    adminApi.settings()
      .then((settings) => {
        if (!active) return;
        const nextPolicies = normalizePolicies(settings.policies);
        setPolicies(nextPolicies);
        setSavedPolicies(nextPolicies);
        setLoadError('');
      })
      .catch((requestError) => {
        if (active) setLoadError(requestError.response?.data?.message || 'Policy content could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [retryKey]);

  const updatePolicy = (key, updates) => {
    setPolicies((current) => ({ ...current, [key]: { ...current[key], ...updates } }));
  };

  const retryLoad = () => {
    setLoading(true);
    setLoadError('');
    setRetryKey((current) => current + 1);
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const settings = await adminApi.updateSettings({ policies });
      const nextPolicies = normalizePolicies(settings.policies);
      setPolicies(nextPolicies);
      setSavedPolicies(nextPolicies);
      toast.success('Store policies saved.');
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'Policy content could not be saved.';
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const selectedSection = sections.find(({ key }) => key === selectedKey) || sections[0];
  const selectedPolicy = policies[selectedSection.key] || { content: '', isPublished: false };
  const selectedPolicyDirty = getPolicyDirty(policies, savedPolicies, selectedSection.key);
  const dirtyCount = sections.filter(({ key }) => getPolicyDirty(policies, savedPolicies, key)).length;
  const publishedCount = sections.filter(({ key }) => Boolean(policies[key]?.isPublished)).length;
  const totalWords = sections.reduce((total, { key }) => total + getWordCount(policies[key]?.content), 0);
  const wordCount = getWordCount(selectedPolicy.content);
  const characterCount = selectedPolicy.content.length;
  const characterPercent = Math.min((characterCount / 12000) * 100, 100);

  return (
    <div className="admin-page admin-policy-page">
      <header className="admin-page-heading policy-page-hero">
        <div className="policy-hero-copy">
          <span className="eyebrow"><Sparkles size={13} aria-hidden="true" /> CUSTOMER INFORMATION</span>
          <h1>Policies, made clear.</h1>
          <p>Keep the important details consistent, easy to find, and ready for your customers.</p>
        </div>
        <div className="policy-hero-mark" aria-hidden="true">
          <ShieldCheck size={26} />
          <span>TRUST<br />STARTS<br />HERE</span>
        </div>
        <div className="policy-hero-note">
          <span><CheckCircle2 size={15} /> Customer-facing content</span>
          <small>Save each change before it appears on the storefront.</small>
        </div>
      </header>

      <section className="policy-metrics" aria-label="Policy overview">
        <PolicyMetric icon={FileText} label="Policy topics" value={sections.length} note="Customer essentials" />
        <PolicyMetric icon={Eye} label="Published" value={publishedCount} note="Visible on your site" variant="is-published" />
        <PolicyMetric icon={EyeOff} label="Drafts" value={sections.length - publishedCount} note="Private until published" variant="is-draft" />
        <PolicyMetric icon={Clock3} label="Words written" value={totalWords.toLocaleString()} note="Across all policies" />
      </section>

      {error && <p className="admin-inline-error policy-save-error" role="alert">{error}</p>}

      {loading ? (
        <div className="policy-loading" role="status" aria-live="polite">
          <span className="policy-loading-mark" />
          <p>Loading your store policies…</p>
        </div>
      ) : loadError ? (
        <div className="policy-load-error" role="alert">
          <span><Info size={19} aria-hidden="true" /></span>
          <div><strong>Policies couldn’t be loaded</strong><p>{loadError}</p></div>
          <button className="admin-button-secondary" type="button" onClick={retryLoad}>
            <RefreshCw size={14} /> Try again
          </button>
        </div>
      ) : (
        <form className="policy-workspace" onSubmit={save}>
          <nav className="admin-panel policy-library" aria-label="Choose a store policy">
            <div className="policy-library-heading">
              <span className="policy-library-icon"><FileText size={17} aria-hidden="true" /></span>
              <div><strong>Policy library</strong><span>{sections.length} storefront topics</span></div>
            </div>
            <div className="policy-library-list">
              {sections.map(({ key, title, description, icon: Icon }) => {
                const policy = policies[key] || { content: '', isPublished: false };
                const isDirty = getPolicyDirty(policies, savedPolicies, key);
                const excerpt = policy.content.replace(/\s+/g, ' ').trim();
                const status = isDirty ? 'Unsaved' : policy.isPublished ? 'Published' : 'Draft';
                return (
                  <button
                    key={key}
                    type="button"
                    className={`policy-library-item${selectedKey === key ? ' is-selected' : ''}`}
                    aria-current={selectedKey === key ? 'page' : undefined}
                    onClick={() => setSelectedKey(key)}
                  >
                    <span className="policy-item-icon"><Icon size={16} aria-hidden="true" /></span>
                    <span className="policy-item-copy">
                      <strong>{title}</strong>
                      <small>{excerpt || description}</small>
                      <span className={`policy-item-status${isDirty ? ' is-unsaved' : policy.isPublished ? ' is-live' : ' is-draft'}`}>
                        <i aria-hidden="true" />{status}
                      </span>
                    </span>
                    <ChevronRight size={15} className="policy-item-arrow" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
            <div className="policy-library-note">
              <Info size={15} aria-hidden="true" />
              <p>Drafts stay private. Publish only after checking that the details are accurate and current.</p>
            </div>
          </nav>

          <section className="admin-panel policy-editor" aria-labelledby="policy-editor-title">
            <div className="policy-editor-heading">
              <div className="policy-editor-title">
                <span className="eyebrow">EDITING POLICY</span>
                <h2 id="policy-editor-title">{selectedSection.title}</h2>
                <p>{selectedSection.description}</p>
              </div>
              <span className={`policy-editor-status${selectedPolicy.isPublished ? ' is-live' : ''}`}>
                {selectedPolicy.isPublished ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
                {selectedPolicy.isPublished ? 'Live on storefront' : 'Private draft'}
              </span>
            </div>

            <div className="policy-editor-toolbar">
              <span><FileText size={14} aria-hidden="true" /> Policy content</span>
              <small>Plain text · Line breaks are preserved</small>
            </div>

            <label className="policy-content-field" htmlFor="policy-content">
              <textarea
                id="policy-content"
                value={selectedPolicy.content}
                onChange={(event) => updatePolicy(selectedSection.key, { content: event.target.value })}
                maxLength={12000}
                rows={17}
                placeholder={`Write the ${selectedSection.title.toLowerCase()} for customers.`}
                aria-describedby="policy-content-help policy-content-count"
              />
              <span className="policy-content-meta" id="policy-content-help">
                <span>Clear, specific wording helps customers know what to expect.</span>
                <span id="policy-content-count">{wordCount.toLocaleString()} words · {characterCount.toLocaleString()} / 12,000 characters</span>
              </span>
              <span className="policy-character-track" role="progressbar" aria-label="Policy character limit" aria-valuemin="0" aria-valuemax="12000" aria-valuenow={characterCount}>
                <span style={{ width: `${characterPercent}%` }} />
              </span>
            </label>

            {selectedPolicy.isPublished && !selectedPolicy.content.trim() && (
              <p className="policy-empty-published-note" role="status">
                This policy is marked as published but has no text. It may not appear in the customer policy list until content is added.
              </p>
            )}

            <div className="policy-publish-card">
              <label className="policy-publish-toggle">
                <input
                  type="checkbox"
                  checked={Boolean(selectedPolicy.isPublished)}
                  onChange={(event) => updatePolicy(selectedSection.key, { isPublished: event.target.checked })}
                />
                <span className="policy-toggle-track" aria-hidden="true"><span /></span>
                <span className="policy-publish-copy">
                  <strong>{selectedPolicy.isPublished ? 'Policy is published' : 'Publish this policy'}</strong>
                  <small>{selectedPolicy.isPublished ? 'Customers can read this policy on your storefront.' : 'Make this policy visible to customers after saving.'}</small>
                </span>
              </label>
              <span className={`policy-publish-badge${selectedPolicy.isPublished ? ' is-live' : ''}`}>
                {selectedPolicy.isPublished ? 'PUBLIC' : 'DRAFT'}
              </span>
            </div>

            <div className="policy-editor-footer">
              <span className={`policy-save-state${dirtyCount ? ' is-dirty' : ''}`}>
                {dirtyCount ? `${dirtyCount} policy ${dirtyCount === 1 ? 'has' : 'have'} unsaved changes` : <><CheckCircle2 size={14} /> All changes saved</>}
              </span>
              <div className="policy-editor-actions">
                {selectedPolicyDirty && (
                  <button
                    className="admin-button-secondary policy-discard-button"
                    type="button"
                    onClick={() => setPolicies((current) => ({ ...current, [selectedSection.key]: savedPolicies[selectedSection.key] }))}
                  >
                    <RotateCcw size={14} /> Discard this edit
                  </button>
                )}
                <button className="admin-button-primary" type="submit" disabled={saving || !dirtyCount}>
                  <Save size={15} /> {saving ? 'Saving policies…' : dirtyCount ? 'Save all changes' : 'Everything saved'}
                </button>
              </div>
            </div>
          </section>
        </form>
      )}

      <p className="policy-legal-note">
        <Info size={14} aria-hidden="true" />
        Review policy wording for accuracy and applicable legal requirements before publishing.
      </p>
    </div>
  );
}
