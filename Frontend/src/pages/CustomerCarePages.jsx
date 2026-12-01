import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { ArrowRight, Bell, BriefcaseBusiness, Building2, CalendarDays, Camera, Check, Clock3, CreditCard, Home, MapPin, MoreVertical, Package, PackageCheck, Pencil, Plus, Search, ShieldCheck, SlidersHorizontal, Tag, Trash2, Truck, Upload, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { customerApi } from '../api/customerApi';
import { catalogApi } from '../api/catalogApi';
import { normalizeApiError } from '../api/client';
import { ErrorState, EmptyState, LoadingState } from '../components/States';
import ResponsiveImage from '../components/ResponsiveImage';
import { formatDate, formatPrice } from '../utils/format';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { tamilNaduDistricts, indianStatesAndTerritories, countrySuggestions } from '../data/addressOptions';
import { getTamilNaduDeliveryEstimate } from '../utils/deliveryEstimate';
import accountCampaignImage from '../assets/Serene Maroon Saree in Temple Glow.png';
import './AddressesPage.css';

const addressSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter a full name.').max(100),
  phone: z.string().trim().min(7, 'Enter a valid phone number.').max(20).regex(/^[+]?[0-9\s().-]+$/, 'Use digits and standard phone symbols only.'),
  addressLine1: z.string().trim().min(3, 'Enter a street address.').max(200),
  addressLine2: z.string().trim().max(200).optional(),
  landmark: z.string().trim().max(150).optional(),
  city: z.string().trim().min(2, 'Enter a city.').max(100),
  state: z.string().trim().min(2, 'Enter a state.').max(100),
  postalCode: z.string().trim().min(4, 'Enter a valid postal code.').max(20),
  country: z.string().trim().min(2).max(80),
  addressType: z.enum(['home', 'work', 'other']),
  addressFor: z.enum(['shipping', 'billing', 'both']),
  isDefault: z.boolean().optional(),
});

const addressTypeOptions = [
  { value: 'home', title: 'Home', description: 'House or apartment', Icon: Home },
  { value: 'work', title: 'Work', description: 'Office or workplace', Icon: BriefcaseBusiness },
  { value: 'other', title: 'Other', description: 'Another destination', Icon: Building2 },
];

const addressUsageOptions = [
  { value: 'both', title: 'Shipping & billing', description: 'Deliveries and invoices', Icon: MapPin },
  { value: 'shipping', title: 'Shipping only', description: 'Parcel delivery address', Icon: Truck },
  { value: 'billing', title: 'Billing only', description: 'Invoice address', Icon: Building2 },
];

function AddressEditor({ address, onClose, onSave, onSavingChange }) {
  const [saving, setSaving] = useState(false);
  const { control, register, handleSubmit, setValue, formState: { errors } } = useForm({ resolver: zodResolver(addressSchema), defaultValues: { country: 'India', addressType: 'home', addressFor: 'both', isDefault: Boolean(address?.isDefault), ...address } });
  const [postalCode, , state, addressFor, addressType, isDefault] = useWatch({ control, name: ['postalCode', 'city', 'state', 'addressFor', 'addressType', 'isDefault'] });
  const deliveryEstimate = getTamilNaduDeliveryEstimate(postalCode, state);
  useEffect(() => {
    if (addressFor === 'billing' && isDefault) setValue('isDefault', false, { shouldDirty: true });
    else if (addressFor !== 'billing' && address?.isDefault && !isDefault) setValue('isDefault', true);
  }, [address?.isDefault, addressFor, isDefault, setValue]);
  const submit = async (values) => {
    setSaving(true);
    onSavingChange(true);
    let saved;
    try {
      const { isDefault, ...addressValues } = values;
      saved = await onSave(addressValues, Boolean(isDefault) && addressValues.addressFor !== 'billing');
    } finally {
      setSaving(false);
      onSavingChange(false);
    }
    if (saved) onClose();
  };
  const errorMessage = (field) => errors[field] ? <span className="address-field-error" id={`address-${field}-error`} role="alert">{errors[field].message}</span> : null;
  return <form className="address-editor address-editor-v2" onSubmit={handleSubmit(submit)} noValidate aria-busy={saving}>
    <div className="address-form-body">
      <div className="address-form-intro">
        <span className="address-form-intro-icon"><MapPin size={19} aria-hidden="true" /></span>
        <div>
          <strong>{address ? 'Update your delivery details' : 'A little detail, a smoother delivery'}</strong>
          <p>Fields marked <span aria-hidden="true">*</span> are required. Your address is saved securely to your account.</p>
        </div>
      </div>

      <section className="address-form-section" aria-labelledby="address-recipient-title">
        <div className="address-form-section-heading">
          <span>01</span>
          <div><h3 id="address-recipient-title">Recipient details</h3><p>Who should we contact for this delivery?</p></div>
        </div>
        <div className="address-form-grid">
          <label className="address-form-field" htmlFor="address-full-name">
            <span>Full name <b>*</b></span>
            <input id="address-full-name" autoComplete="name" placeholder="Name on the parcel" aria-required="true" aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? 'address-fullName-error' : undefined} {...register('fullName')} />
            {errorMessage('fullName')}
          </label>
          <label className="address-form-field" htmlFor="address-phone">
            <span>Phone number <b>*</b></span>
            <input id="address-phone" type="tel" autoComplete="tel" inputMode="tel" maxLength={20} placeholder="+91 98765 43210" aria-required="true" aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'address-phone-error' : 'address-phone-hint'} {...register('phone')} />
            {errorMessage('phone')}
            {!errors.phone && <small id="address-phone-hint">Use a number the courier can reach.</small>}
          </label>
        </div>
      </section>

      <section className="address-form-section" aria-labelledby="address-location-title">
        <div className="address-form-section-heading">
          <span>02</span>
          <div><h3 id="address-location-title">Delivery location</h3><p>Enter the complete address so your parcel finds you easily.</p></div>
        </div>
        <div className="address-form-grid">
          <label className="address-form-field address-form-field-wide" htmlFor="address-line-1">
            <span>Address line 1 <b>*</b></span>
            <input id="address-line-1" autoComplete="address-line1" placeholder="House / flat, street and area" aria-required="true" aria-invalid={Boolean(errors.addressLine1)} aria-describedby={errors.addressLine1 ? 'address-addressLine1-error' : undefined} {...register('addressLine1')} />
            {errorMessage('addressLine1')}
          </label>
          <label className="address-form-field" htmlFor="address-line-2">
            <span>Address line 2 <em>Optional</em></span>
            <input id="address-line-2" autoComplete="address-line2" placeholder="Apartment, suite or floor" {...register('addressLine2')} />
          </label>
          <label className="address-form-field" htmlFor="address-landmark">
            <span>Landmark <em>Optional</em></span>
            <input id="address-landmark" placeholder="Near a well-known place" {...register('landmark')} />
          </label>
          <label className="address-form-field" htmlFor="address-city">
            <span>City or district <b>*</b></span>
            <input id="address-city" list="tamil-nadu-districts" autoComplete="address-level2" placeholder="Start typing your district" aria-required="true" aria-invalid={Boolean(errors.city)} aria-describedby={errors.city ? 'address-city-error' : 'address-city-hint'} {...register('city')} />
            <datalist id="tamil-nadu-districts">{tamilNaduDistricts.map((district) => <option value={district} key={district} />)}</datalist>
            {errorMessage('city')}
            {!errors.city && <small id="address-city-hint">Suggestions are available for Tamil Nadu districts.</small>}
          </label>
          <label className="address-form-field" htmlFor="address-state">
            <span>State or union territory <b>*</b></span>
            <input id="address-state" list="indian-states" autoComplete="address-level1" placeholder="Select or enter a state" aria-required="true" aria-invalid={Boolean(errors.state)} aria-describedby={errors.state ? 'address-state-error' : undefined} {...register('state')} />
            <datalist id="indian-states">{indianStatesAndTerritories.map((stateOption) => <option value={stateOption} key={stateOption} />)}</datalist>
            {errorMessage('state')}
          </label>
          <label className="address-form-field" htmlFor="address-postal-code">
            <span>PIN or postal code <b>*</b></span>
            <input id="address-postal-code" autoComplete="postal-code" inputMode="numeric" maxLength={12} placeholder="6-digit PIN code" aria-required="true" aria-invalid={Boolean(errors.postalCode)} aria-describedby={errors.postalCode ? 'address-postalCode-error' : 'address-postal-hint'} {...register('postalCode')} />
            {errorMessage('postalCode')}
            {!errors.postalCode && <small id="address-postal-hint">Helps us estimate delivery for Tamil Nadu.</small>}
          </label>
          <label className="address-form-field" htmlFor="address-country">
            <span>Country <b>*</b></span>
            <input id="address-country" list="country-options" autoComplete="country-name" placeholder="Select or enter a country" aria-required="true" aria-invalid={Boolean(errors.country)} aria-describedby={errors.country ? 'address-country-error' : undefined} {...register('country')} />
            <datalist id="country-options">{countrySuggestions.map((country) => <option value={country} key={country} />)}</datalist>
            {errorMessage('country')}
          </label>
        </div>
        <div className={`address-estimate-status${deliveryEstimate ? ' is-estimated' : ''}`} role="status">
          <MapPin size={16} aria-hidden="true" />
          <span>{deliveryEstimate ? deliveryEstimate.message : 'Add a valid Tamil Nadu PIN and state to see a delivery estimate.'}</span>
        </div>
      </section>

      <section className="address-form-section" aria-labelledby="address-preferences-title">
        <div className="address-form-section-heading">
          <span>03</span>
          <div><h3 id="address-preferences-title">Save this address as</h3><p>Choose how you would like to use and recognise it.</p></div>
        </div>
        <fieldset className="address-choice-group">
          <legend>Address label <b>*</b></legend>
          <div className="address-choice-grid address-type-choices">
            {addressTypeOptions.map(({ value, title, description, Icon }) => <label className={`address-choice-card${addressType === value ? ' is-selected' : ''}`} key={value}>
              <input type="radio" value={value} aria-label={`${title}: ${description}`} {...register('addressType')} />
              <span className="address-choice-icon"><Icon size={17} aria-hidden="true" /></span>
              <span className="address-choice-copy"><strong>{title}</strong><small>{description}</small></span>
              {addressType === value && <Check className="address-choice-check" size={16} aria-hidden="true" />}
            </label>)}
          </div>
        </fieldset>
        <fieldset className="address-choice-group">
          <legend>Use this address for <b>*</b></legend>
          <div className="address-choice-grid address-usage-choices">
            {addressUsageOptions.map(({ value, title, description, Icon }) => <label className={`address-choice-card${addressFor === value ? ' is-selected' : ''}`} key={value}>
              <input type="radio" value={value} aria-label={`${title}: ${description}`} {...register('addressFor')} />
              <span className="address-choice-icon"><Icon size={17} aria-hidden="true" /></span>
              <span className="address-choice-copy"><strong>{title}</strong><small>{description}</small></span>
              {addressFor === value && <Check className="address-choice-check" size={16} aria-hidden="true" />}
            </label>)}
          </div>
        </fieldset>
        <label className={`address-default-card${address?.isDefault && addressFor !== 'billing' ? ' is-current-default' : ''}${addressFor === 'billing' ? ' is-unavailable' : ''}`}>
          <input type="checkbox" {...register('isDefault')} disabled={Boolean(address?.isDefault) || addressFor === 'billing'} />
          <span className="address-default-check"><Check size={15} aria-hidden="true" /></span>
          <span className="address-default-copy">
            <strong>{addressFor === 'billing' ? 'Billing-only address' : address?.isDefault ? 'Your default delivery address' : 'Make this my default address'}</strong>
            <small>{addressFor === 'billing' ? 'This address will not be your default for delivery.' : address?.isDefault ? 'This address is currently selected by default.' : 'We’ll preselect this address when you check out.'}</small>
          </span>
          <span className="address-default-badge">{addressFor === 'billing' ? 'NOT AVAILABLE' : address?.isDefault ? 'DEFAULT' : 'OPTIONAL'}</span>
        </label>
      </section>
    </div>
    <div className="address-form-actions">
      <p>Your address can be updated any time from your account.</p>
      <div>
        <button className="address-form-cancel" type="button" onClick={onClose} disabled={saving}>Cancel</button>
        <button className="address-form-submit" type="submit" disabled={saving}>{saving ? 'Saving address…' : address ? 'Save changes' : 'Save address'} {saving ? <Clock3 size={16} /> : <ArrowRight size={16} />}</button>
      </div>
    </div>
  </form>;
}

export function AddressesPage() {
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState(undefined);
  const [activeTab, setActiveTab] = useState('shipping');
  const [removalTarget, setRemovalTarget] = useState(null);
  const [openAddressMenuId, setOpenAddressMenuId] = useState(null);
  const [editorSaving, setEditorSaving] = useState(false);
  const dialogRef = useRef(null);
  const removeDialogRef = useRef(null);
  const addressMenuRef = useRef(null);
  const addressMenuTriggerRef = useRef(null);
  const focusAddressMenuItemRef = useRef(null);
  const editorSavingRef = useRef(false);
  const closeEditor = useCallback(() => {
    if (!editorSavingRef.current) setEditor(undefined);
  }, []);
  const setEditorSavingState = useCallback((saving) => {
    editorSavingRef.current = saving;
    setEditorSaving(saving);
  }, []);
  const closeRemoveDialog = useCallback(() => setRemovalTarget(null), []);
  useDialogFocus(editor !== undefined, dialogRef, closeEditor, '.address-editor-v2 input:not([type="radio"]):not(:disabled)');
  useDialogFocus(removalTarget !== null, removeDialogRef, closeRemoveDialog);
  useEffect(() => {
    if (!openAddressMenuId) return undefined;

    if (focusAddressMenuItemRef.current) {
      const menuItems = addressMenuRef.current?.querySelectorAll('[role="menuitem"]');
      if (menuItems?.length) {
        const index = focusAddressMenuItemRef.current === 'last' ? menuItems.length - 1 : 0;
        menuItems[index].focus();
      }
      focusAddressMenuItemRef.current = null;
    }

    const handlePointerDown = (event) => {
      if (!addressMenuRef.current?.contains(event.target)) setOpenAddressMenuId(null);
    };
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      addressMenuTriggerRef.current?.focus();
      setOpenAddressMenuId(null);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openAddressMenuId]);
  const [busy, setBusy] = useState('');
  const load = useCallback(async () => { try { setAddresses(await customerApi.addresses() || []); setError(''); } catch (requestError) { setError(normalizeApiError(requestError).message); } finally { setLoading(false); } }, []);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  const save = async (values, makeDefault) => {
    try {
      if (editor?._id) {
        let updated = await customerApi.updateAddress(editor._id, values);
        if (makeDefault && !updated.isDefault && updated.addressFor !== 'billing') updated = await customerApi.setDefaultAddress(updated._id);
        if (editor.isDefault && updated.addressFor === 'billing') {
          setAddresses(await customerApi.addresses());
          toast.success('Address updated.');
          return true;
        }
        setAddresses((current) => current.map((item) => {
          const isUpdatedAddress = String(item._id) === String(updated._id);
          return {
            ...item,
            ...(isUpdatedAddress ? updated : {}),
            isDefault: isUpdatedAddress ? Boolean(updated.isDefault) : makeDefault ? false : item.isDefault,
          };
        }));
        toast.success('Address updated.');
        return true;
      } else {
        const created = await customerApi.createAddress({ ...values, isDefault: makeDefault });
        setAddresses((current) => [...current.map((item) => ({ ...item, isDefault: created.isDefault ? false : item.isDefault })), created]);
        toast.success('Address added.');
        return true;
      }
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
      return false;
    }
  };
  const setDefault = async (id) => { setBusy(id); try { const address = await customerApi.setDefaultAddress(id); setAddresses((current) => current.map((item) => ({ ...item, isDefault: String(item._id) === String(address._id) }))); toast.success('Default address updated.'); } catch (requestError) { toast.error(normalizeApiError(requestError).message); } finally { setBusy(''); } };
  const remove = async () => {
    if (!removalTarget) return;
    const address = removalTarget;
    setBusy(address._id);
    try {
      await customerApi.deleteAddress(address._id);
      if (address.isDefault) setAddresses(await customerApi.addresses());
      else setAddresses((current) => current.filter((item) => String(item._id) !== String(address._id)));
      toast.success('Address removed.');
      closeRemoveDialog();
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
    } finally {
      setBusy('');
    }
  };
  const visibleAddresses = activeTab === 'shipping'
    ? addresses.filter((address) => address.addressFor !== 'billing')
    : addresses;
  const handleTabKeyDown = (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const nextTab = event.key === 'Home' ? 'shipping'
      : event.key === 'End' ? 'saved'
        : activeTab === 'shipping' ? 'saved' : 'shipping';
    setActiveTab(nextTab);
    document.getElementById(`${nextTab}-addresses-tab`)?.focus();
  };
  const handleAddressMenuKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      addressMenuTriggerRef.current?.focus();
      setOpenAddressMenuId(null);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const menuItems = Array.from(addressMenuRef.current?.querySelectorAll('[role="menuitem"]:not(:disabled)') || []);
    if (!menuItems.length) return;
    event.preventDefault();
    const currentIndex = menuItems.indexOf(document.activeElement);
    const nextIndex = event.key === 'Home' ? 0
      : event.key === 'End' ? menuItems.length - 1
        : currentIndex === -1 ? (event.key === 'ArrowDown' ? 0 : menuItems.length - 1)
          : (currentIndex + (event.key === 'ArrowDown' ? 1 : -1) + menuItems.length) % menuItems.length;
    menuItems[nextIndex].focus();
  };
  const editorDialog = editor !== undefined ? createPortal(
    <div className="modal-backdrop address-editor-backdrop">
      <section ref={dialogRef} className="address-modal address-modal-v2" role="dialog" aria-modal="true" aria-labelledby="address-editor-title" aria-describedby="address-editor-description">
        <header>
          <div className="address-modal-heading">
            <span className="eyebrow">{editor?._id ? 'UPDATE YOUR ADDRESS BOOK' : 'YOUR ADDRESS BOOK'}</span>
            <h2 id="address-editor-title">{editor?._id ? 'Edit delivery address' : 'Add a delivery address'}</h2>
            <p id="address-editor-description">{editor?._id ? 'Check your details and save any changes.' : 'Tell us where your next Nishree favourite should arrive.'}</p>
          </div>
          <button className="icon-button" type="button" aria-label="Close address editor" onClick={closeEditor} disabled={editorSaving}><X size={18} /></button>
        </header>
        <AddressEditor address={editor?._id ? editor : undefined} onClose={closeEditor} onSave={save} onSavingChange={setEditorSavingState} />
      </section>
    </div>,
    document.body,
  ) : null;
  const removalDialog = removalTarget ? createPortal(
    <div className="addresses-remove-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) closeRemoveDialog(); }}>
      <section ref={removeDialogRef} className="addresses-remove-dialog" role="alertdialog" aria-modal="true" aria-labelledby="addresses-remove-title" aria-describedby="addresses-remove-description">
        <span className="addresses-remove-icon"><Trash2 size={21} aria-hidden="true" /></span>
        <h2 id="addresses-remove-title">Remove this address?</h2>
        <p id="addresses-remove-description">The address for <strong>{removalTarget.fullName}</strong> will be removed from your saved addresses. You can add it again any time.</p>
        <div className="addresses-remove-actions">
          <button type="button" className="addresses-cancel-remove" onClick={closeRemoveDialog} disabled={busy === removalTarget._id}>Cancel</button>
          <button type="button" className="addresses-confirm-remove" onClick={() => void remove()} disabled={busy === removalTarget._id}>{busy === removalTarget._id ? 'Removing…' : 'Remove'}</button>
        </div>
      </section>
    </div>,
    document.body,
  ) : null;

  return <div className="page-wrap addresses-page luxury-addresses-page">
    <div className="breadcrumbs"><Link to="/account">My account</Link><span>/</span><span>Addresses</span></div>
    <header className="addresses-page-header account-story-page-header">
      <div>
        <span className="eyebrow">YOUR NISHREE STORY</span>
        <h1>My Addresses</h1>
        <p>Manage your delivery addresses with ease.</p>
      </div>
      <button type="button" className="button button-primary addresses-add-button" onClick={() => setEditor(null)}><Plus size={17} /> Add new address</button>
    </header>

    <section className="addresses-delivery-guide" aria-label="Delivery information">
      <span className="addresses-delivery-icon"><Truck size={24} aria-hidden="true" /></span>
      <div className="addresses-delivery-copy">
        <h2>Made for your next delivery</h2>
        <p>Choose your district, state and country from the suggestions or enter another location. Tamil Nadu estimates use PIN-to-district records; courier availability is confirmed at dispatch.</p>
      </div>
      <span className="addresses-count">{loading ? '…' : `${addresses.length} ${addresses.length === 1 ? 'address' : 'addresses'}`}</span>
    </section>

    <div className="addresses-tabs" role="tablist" aria-label="Address views">
      <button type="button" role="tab" id="shipping-addresses-tab" tabIndex={activeTab === 'shipping' ? 0 : -1} aria-selected={activeTab === 'shipping'} aria-controls="addresses-panel" className={activeTab === 'shipping' ? 'is-active' : ''} onClick={() => setActiveTab('shipping')} onKeyDown={handleTabKeyDown}>
        <Truck size={17} aria-hidden="true" /> Shipping &amp; billing
      </button>
      <button type="button" role="tab" id="saved-addresses-tab" tabIndex={activeTab === 'saved' ? 0 : -1} aria-selected={activeTab === 'saved'} aria-controls="addresses-panel" className={activeTab === 'saved' ? 'is-active' : ''} onClick={() => setActiveTab('saved')} onKeyDown={handleTabKeyDown}>
        <MapPin size={17} aria-hidden="true" /> Saved addresses
      </button>
    </div>

    <section className="addresses-list-panel" id="addresses-panel" role="tabpanel" aria-labelledby={activeTab === 'shipping' ? 'shipping-addresses-tab' : 'saved-addresses-tab'}>
      {loading ? <LoadingState label="Gathering your saved addresses…" /> : error ? <ErrorState message={error} onRetry={() => { setLoading(true); setError(''); void load(); }} /> : visibleAddresses.length ? <div className="addresses-card-list">{visibleAddresses.map((address) => {
        const estimate = getTamilNaduDeliveryEstimate(address.postalCode, address.state);
        const usageLabel = address.addressFor === 'shipping' ? 'Shipping' : address.addressFor === 'billing' ? 'Billing' : 'Shipping & billing';
        const AddressTypeIcon = address.addressType === 'home' ? Home : address.addressType === 'work' ? BriefcaseBusiness : Building2;
        const addressId = String(address._id);
        const menuId = `address-menu-${addressId}`;
        const menuTriggerId = `address-menu-trigger-${addressId}`;
        const menuOpen = openAddressMenuId === addressId;
        const addressBusy = String(busy) === addressId;
        return <article className={`saved-address-card${address.isDefault ? ' is-default' : ''}${menuOpen ? ' has-open-menu' : ''}`} key={address._id} aria-labelledby={`address-name-${addressId}`}>
          <span className="addresses-card-pin"><AddressTypeIcon size={24} aria-hidden="true" /></span>
          <div className="addresses-card-info">
            <div className="addresses-card-heading">
              <h2 id={`address-name-${addressId}`}>{address.fullName}</h2>
              <div className="addresses-card-labels">
                <span className="address-type-pill">{address.addressType}</span>
                <span className="address-use-pill">{usageLabel}</span>
                {address.isDefault && <span className="default-mark"><Check size={12} aria-hidden="true" /> Default</span>}
              </div>
            </div>
            <a className="addresses-card-phone" href={`tel:${address.phone}`}>{address.phone}</a>
            <address>
              <span>{address.addressLine1}{address.addressLine2 ? `, ${address.addressLine2}` : ''}</span>
              {address.landmark && <span>Near {address.landmark}</span>}
              <span>{address.city}, {address.state} {address.postalCode}</span>
              <span>{address.country}</span>
            </address>
            {(estimate || address.isDefault) && <div className="addresses-card-delivery">
              {estimate && <span className="addresses-card-estimate"><Truck size={14} aria-hidden="true" /> Estimated delivery: <strong>{estimate.days}</strong></span>}
              {address.isDefault && <span className="addresses-card-selected"><Check size={13} aria-hidden="true" /> Delivering to this address</span>}
            </div>}
          </div>
          <div
            className="addresses-card-menu"
            ref={menuOpen ? addressMenuRef : null}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setOpenAddressMenuId(null);
            }}
          >
            <button
              ref={menuOpen ? addressMenuTriggerRef : null}
              id={menuTriggerId}
              type="button"
              className="addresses-card-menu-trigger"
              aria-label={`More options for ${address.fullName}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-controls={menuOpen ? menuId : undefined}
              onClick={() => setOpenAddressMenuId((current) => current === addressId ? null : addressId)}
              onKeyDown={(event) => {
                if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
                event.preventDefault();
                event.stopPropagation();
                if (menuOpen) {
                  const menuItems = addressMenuRef.current?.querySelectorAll('[role="menuitem"]:not(:disabled)');
                  const index = event.key === 'ArrowUp' ? menuItems?.length - 1 : 0;
                  menuItems?.[index]?.focus();
                  return;
                }
                focusAddressMenuItemRef.current = event.key === 'ArrowUp' ? 'last' : 'first';
                setOpenAddressMenuId(addressId);
              }}
            >
              <MoreVertical size={19} aria-hidden="true" />
            </button>
            {menuOpen && <div id={menuId} className="addresses-card-menu-options" role="menu" aria-labelledby={menuTriggerId} onKeyDown={handleAddressMenuKeyDown}>
              <button type="button" role="menuitem" disabled={addressBusy} onClick={() => { setOpenAddressMenuId(null); setEditor(address); }}><Pencil size={15} aria-hidden="true" /> Edit Address</button>
              {address.addressFor !== 'billing' && !address.isDefault && <button type="button" role="menuitem" className="addresses-menu-default" disabled={addressBusy} onClick={() => { setOpenAddressMenuId(null); void setDefault(addressId); }}><Check size={15} aria-hidden="true" /> Set as default</button>}
              <span className="addresses-menu-divider" role="separator" />
              <button type="button" role="menuitem" className="addresses-menu-remove" disabled={addressBusy} onClick={() => { setOpenAddressMenuId(null); setRemovalTarget(address); }}><Trash2 size={15} aria-hidden="true" /> Remove Address</button>
            </div>}
          </div>
        </article>;
      })}</div> : <EmptyState title={activeTab === 'shipping' ? 'No shipping addresses yet.' : 'No saved addresses yet.'}><span>Add a delivery address to make your next checkout simpler.</span><button className="button button-primary" type="button" onClick={() => setEditor(null)}><Plus size={15} /> Add your first address</button></EmptyState>}
    </section>

    <section className="addresses-discover" aria-label="Discover more sarees">
      <div className="addresses-discover-copy">
        <span className="eyebrow">A little more to love</span>
        <h2>Discover more beautiful sarees</h2>
        <p>Explore our latest collection and find your perfect match.</p>
        <Link className="addresses-discover-button" to="/shop">Continue Shopping <ArrowRight size={16} /></Link>
      </div>
      <div className="addresses-discover-image">
        <ResponsiveImage src={accountCampaignImage} responsiveKey="/assets/Serene Maroon Saree in Temple Glow.png" alt="Elegant Nishree saree from the latest collection" loading="lazy" decoding="async" sizes="(max-width: 700px) 100vw, 42vw" />
      </div>
    </section>

    {editorDialog}
    {removalDialog}
  </div>;
}

const preferenceGroups = [
  { title: 'In your Nishree account', fields: [['inAppNotifications', 'In-app notifications'], ['orderUpdates', 'Order updates'], ['paymentUpdates', 'Payment updates'], ['shippingUpdates', 'Shipping updates'], ['returnUpdates', 'Return updates'], ['exchangeUpdates', 'Exchange updates'], ['refundUpdates', 'Refund updates'], ['systemUpdates', 'Account and system updates']] },
  { title: 'Messages and offers', fields: [['emailNotifications', 'Transactional email'], ['smsNotifications', 'Transactional SMS'], ['whatsappNotifications', 'Transactional WhatsApp'], ['promotionalInApp', 'Offers in your account'], ['promotionalEmail', 'Offers by email'], ['promotionalSms', 'Offers by SMS'], ['promotionalWhatsapp', 'Offers by WhatsApp']] },
];

const notificationFilters = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'orders', label: 'Orders', types: ['order', 'payment', 'refund'] },
  { key: 'delivery', label: 'Delivery', types: ['shipping'] },
  { key: 'offers', label: 'Offers', types: ['promotion'] },
  { key: 'account', label: 'Account updates', types: ['return', 'exchange', 'system'] },
];

const notificationIcon = (type) => ({
  order: Package,
  payment: CreditCard,
  refund: CreditCard,
  shipping: Truck,
  promotion: Tag,
  return: PackageCheck,
  exchange: PackageCheck,
  system: ShieldCheck,
}[type] || Bell);

const notificationTarget = (notification) => {
  if (notification.actionUrl?.startsWith('/')) return notification.actionUrl;
  const orderId = notification.relatedOrder?._id || notification.relatedOrder;
  if (orderId && ['order', 'payment', 'shipping', 'refund'].includes(notification.type)) return `/account/orders/${orderId}`;
  if (['return', 'exchange'].includes(notification.type)) return '/account/returns';
  if (notification.type === 'promotion') return '/shop';
  return '/account';
};

export function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [notificationPage, setNotificationPage] = useState(1);
  const [notificationPagination, setNotificationPagination] = useState(null);
  const [loadingMoreNotifications, setLoadingMoreNotifications] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [preferences, setPreferences] = useState(null);
  const [preferencesError, setPreferencesError] = useState('');
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [deletingNotification, setDeletingNotification] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState('');
  const load = useCallback(async () => {
    try {
      const [listResult, unreadResult, preferenceResult] = await Promise.allSettled([
        customerApi.notifications({ page: 1, limit: 100 }),
        customerApi.notifications({ page: 1, limit: 1, isRead: false }),
        customerApi.notificationPreferences(),
      ]);
      if (listResult.status === 'rejected') throw listResult.reason;
      const list = listResult.value;
      setNotifications(list.notifications || []);
      setNotificationPage(1);
      setNotificationPagination(list.pagination || null);
      setTotalCount(list.pagination?.total ?? list.notifications?.length ?? 0);
      setUnreadCount(unreadResult.status === 'fulfilled'
        ? unreadResult.value.pagination?.total ?? unreadResult.value.notifications?.filter((item) => !item.isRead).length ?? 0
        : (list.notifications || []).filter((item) => !item.isRead).length);
      if (unreadResult.status === 'rejected') toast.error(`Unread notification count could not be refreshed. ${normalizeApiError(unreadResult.reason).message}`);
      if (preferenceResult.status === 'fulfilled') {
        setPreferences(preferenceResult.value || {});
        setPreferencesError('');
      } else {
        setPreferencesError(normalizeApiError(preferenceResult.reason).message);
      }
      setError('');
    } catch (requestError) {
      setNotifications([]);
      setNotificationPage(1);
      setNotificationPagination(null);
      setTotalCount(0);
      setUnreadCount(0);
      setPreferences(null);
      setError(normalizeApiError(requestError).message);
    }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  const loadMoreNotifications = async () => {
    const nextPage = notificationPage + 1;
    setLoadingMoreNotifications(true);
    try {
      const result = await customerApi.notifications({ page: nextPage, limit: 100 });
      setNotifications((current) => {
        const existingIds = new Set(current.map((item) => String(item._id)));
        return [...current, ...(result.notifications || []).filter((item) => !existingIds.has(String(item._id)))];
      });
      setNotificationPage(nextPage);
      setNotificationPagination(result.pagination || null);
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
    } finally {
      setLoadingMoreNotifications(false);
    }
  };

  const markRead = async (notification) => {
    if (notification.isRead) return;
    try { const updated = await customerApi.markNotificationRead(notification._id); setNotifications((current) => current.map((item) => String(item._id) === String(notification._id) ? updated : item)); setUnreadCount((current) => Math.max(0, current - 1)); window.dispatchEvent(new Event('nishree:notifications-updated')); }
    catch (requestError) { toast.error(normalizeApiError(requestError).message); }
  };
  const removeNotification = async (notification) => {
    setDeletingNotification(String(notification._id));
    try {
      await customerApi.deleteNotification(notification._id);
      setNotifications((current) => current.filter((item) => String(item._id) !== String(notification._id)));
      setTotalCount((current) => Math.max(0, current - 1));
      if (!notification.isRead) setUnreadCount((current) => Math.max(0, current - 1));
      setNotificationPagination((current) => {
        if (!current) return current;
        const total = Math.max(0, current.total - 1);
        return { ...current, total, totalPages: Math.ceil(total / current.limit) };
      });
      window.dispatchEvent(new Event('nishree:notifications-updated'));
      toast.success('Notification deleted.');
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
    } finally {
      setDeletingNotification('');
    }
  };
  const toggle = async (field, checked) => {
    setSaving(field);
    try { const updated = await customerApi.updateNotificationPreferences({ [field]: checked }); setPreferences(updated); setPreferencesError(''); toast.success('Notification preference saved.'); }
    catch (requestError) { toast.error(normalizeApiError(requestError).message); }
    finally { setSaving(''); }
  };
  const markAll = async () => { try { await customerApi.markAllNotificationsRead(); setNotifications((current) => current.map((item) => ({ ...item, isRead: true }))); setUnreadCount(0); window.dispatchEvent(new Event('nishree:notifications-updated')); toast.success('Notifications marked as read.'); } catch (requestError) { toast.error(normalizeApiError(requestError).message); } };
  const clearAll = async () => {
    if (!window.confirm('Clear all notifications from your account? This cannot be undone.')) return;
    try { await customerApi.clearNotifications(); setNotifications([]); setNotificationPage(1); setNotificationPagination(null); setTotalCount(0); setUnreadCount(0); window.dispatchEvent(new Event('nishree:notifications-updated')); toast.success('Notifications cleared.'); }
    catch (requestError) { toast.error(normalizeApiError(requestError).message); }
  };
  const activeFilter = notificationFilters.find((item) => item.key === category);
  const visibleNotifications = category === 'unread'
    ? notifications.filter((item) => !item.isRead)
    : activeFilter?.types
      ? notifications.filter((item) => activeFilter.types.includes(item.type))
      : notifications;
  const query = search.trim().toLocaleLowerCase();
  const filteredNotifications = visibleNotifications.filter((item) => !query || `${item.title || ''} ${item.message || ''} ${item.type || ''} ${item.relatedOrder?.orderNumber || ''}`.toLocaleLowerCase().includes(query));
  const readCount = Math.max(0, totalCount - unreadCount);
  return <div className="page-wrap notifications-page">
    <nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/account">My account</Link><span>/</span><span aria-current="page">Notifications</span></nav>
    <header className="account-story-page-header">
      <div><span className="eyebrow">YOUR NISHREE STORY</span><h1>Notifications</h1><p>Stay updated with your orders, deliveries and account activity.</p></div>
      <div className="notification-actions">
        {unreadCount > 0 && <button type="button" className="button button-outline" onClick={() => void markAll()}><Check size={15} /> Mark all as read</button>}
        {totalCount > 0 && <button type="button" className="button button-quiet" onClick={() => void clearAll()}><Trash2 size={15} /> Clear notifications</button>}
        <a className="button button-outline notification-preferences-link" href="#notification-preferences"><SlidersHorizontal size={15} /> Preferences</a>
      </div>
    </header>
    {!loading && !error && <section className="notification-summary-grid" aria-label="Notification totals">
      <article><span>Total notifications</span><strong>{totalCount}</strong></article>
      <article><span>Unread notifications</span><strong>{unreadCount}</strong></article>
      <article><span>Read notifications</span><strong>{readCount}</strong></article>
    </section>}
    <div className="notification-toolbar">
      <label className="notification-search"><Search size={16} aria-hidden="true" /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search notifications" aria-label="Search notifications" /></label>
      <div className="notification-category-tabs" role="tablist" aria-label="Filter notifications">{notificationFilters.map((filter) => <button key={filter.key} type="button" role="tab" aria-selected={category === filter.key} className={category === filter.key ? 'is-active' : ''} onClick={() => setCategory(filter.key)}>{filter.label}</button>)}</div>
    </div>
    {loading ? <LoadingState label="Checking your account updates…" /> : error ? <ErrorState message={error} onRetry={() => { setLoading(true); setError(''); void load(); }} /> : <div className="notification-layout">
      <section className="notification-list-panel" aria-live="polite">
        <div className="section-heading-row"><div><span className="eyebrow">Your updates</span><h2>{activeFilter?.label || 'Recent notifications'}</h2></div><span className="notification-result-count">{filteredNotifications.length} shown</span></div>
        {filteredNotifications.length ? filteredNotifications.map((notification) => {
          const target = notificationTarget(notification);
          const Icon = notificationIcon(notification.type);
          const orderNumber = notification.relatedOrder?.orderNumber || (notification.relatedOrder ? `Order · ${String(notification.relatedOrder).slice(-8).toUpperCase()}` : '');
          return <article className={`notification-item${notification.isRead ? ' is-read' : ' is-unread'}`} key={notification._id}>
            <span className="notification-dot"><Icon size={16} aria-hidden="true" /></span>
            <div className="notification-copy">
              <div className="notification-item-meta"><time dateTime={notification.createdAt}>{formatDate(notification.createdAt)}</time><span className="notification-read-state">{notification.isRead ? 'Read' : 'Unread'}</span></div>
              <Link to={target} className="notification-title-link" onClick={() => void markRead(notification)}>{notification.title}</Link>
              <p>{notification.message}</p>
              {orderNumber && <span className="notification-order-reference">{orderNumber}</span>}
              <Link className="notification-detail-link" to={target} onClick={() => void markRead(notification)}>View details <ArrowRight size={13} /></Link>
            </div>
            <div className="notification-item-actions">
              {!notification.isRead && <button type="button" className="mark-read" aria-label="Mark notification as read" onClick={() => void markRead(notification)}><Check size={14} /></button>}
              <button type="button" className="delete-notification" aria-label={`Delete ${notification.title}`} title="Delete notification" disabled={deletingNotification === String(notification._id)} onClick={() => void removeNotification(notification)}><Trash2 size={14} /></button>
            </div>
          </article>;
        }) : <p className="quiet-note">{category === 'unread' || totalCount === 0 ? "You're all caught up! You have no new notifications." : 'No notifications match this filter.'}</p>}
        {notificationPagination && notificationPage < notificationPagination.totalPages && <button className="button button-outline notification-load-more" type="button" onClick={() => void loadMoreNotifications()} disabled={loadingMoreNotifications}>{loadingMoreNotifications ? 'Loading updates…' : 'Load more notifications'}</button>}
      </section>
      <section className="preferences-panel" id="notification-preferences">
        <div><span className="eyebrow">Your preferences</span><h2>How we keep in touch</h2><p>Choose which updates you would like to receive. Message delivery depends on the channels configured for your account.</p></div>
        {preferencesError ? <p className="field-error" role="alert">Your notification preferences could not be loaded. {preferencesError}</p> : preferenceGroups.map((group) => <fieldset className="preference-group" key={group.title}><legend>{group.title}</legend>{group.fields.map(([field, label]) => <label className="preference-row" key={field}><span>{label}</span><input type="checkbox" checked={Boolean(preferences?.[field])} disabled={saving === field} onChange={(event) => void toggle(field, event.target.checked)} /><span className="toggle-track" aria-hidden="true" /></label>)}</fieldset>)}
      </section>
    </div>}
  </div>;
}

const returnReasons = ['damaged_product', 'wrong_product', 'different_from_description', 'quality_issue', 'size_or_fit', 'other'];
const exchangeReasons = ['wrong_product', 'damaged_product', 'different_from_description', 'size_or_fit', 'color_change', 'other'];
const RETURN_EXCHANGE_WINDOW_DAYS = 7;
const titleCase = (value = '') => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const statusClass = (value = '') => `status-${String(value).toLowerCase().replaceAll('_', '-')}`;
const requestStatusLabel = (status = '') => {
  if (status === 'requested') return 'Pending';
  if (status === 'under_review') return 'Under review';
  if (status === 'approved' || status === 'rejected' || status === 'completed' || status === 'cancelled') return titleCase(status);
  if (['pickup_scheduled', 'in_transit', 'original_in_transit', 'received', 'original_received', 'inspection_passed', 'inspection_failed', 'refund_pending', 'replacement_pending', 'replacement_shipped'].includes(status)) return 'Processing';
  return titleCase(status);
};
const returnTimelineStages = [
  { label: 'Request submitted', statuses: ['requested', 'under_review', 'approved', 'rejected', 'pickup_scheduled', 'in_transit', 'received', 'inspection_passed', 'inspection_failed', 'refund_pending', 'completed'] },
  { label: 'Under review', statuses: ['under_review', 'approved', 'rejected', 'pickup_scheduled', 'in_transit', 'received', 'inspection_passed', 'inspection_failed', 'refund_pending', 'completed'] },
  { label: 'Approved', statuses: ['approved', 'pickup_scheduled', 'in_transit', 'received', 'inspection_passed', 'refund_pending', 'completed'] },
  { label: 'Pickup scheduled', statuses: ['pickup_scheduled', 'in_transit', 'received', 'inspection_passed', 'inspection_failed', 'refund_pending', 'completed'] },
  { label: 'Product received', statuses: ['received', 'inspection_passed', 'inspection_failed', 'refund_pending', 'completed'] },
  { label: 'Refund processing', statuses: ['refund_pending', 'completed'] },
  { label: 'Completed', statuses: ['completed'] },
];

const returnStatusFilters = [
  ['all', 'All requests'],
  ['pending', 'Pending'],
  ['approved', 'Approved'],
  ['rejected', 'Rejected'],
  ['processing', 'Processing'],
  ['completed', 'Completed'],
];
const exchangeTimelineStages = [
  { label: 'Request submitted', statuses: ['requested', 'under_review', 'approved', 'rejected', 'pickup_scheduled', 'original_in_transit', 'original_received', 'inspection_passed', 'inspection_failed', 'replacement_pending', 'replacement_shipped', 'completed'] },
  { label: 'Under review', statuses: ['under_review', 'approved', 'rejected', 'pickup_scheduled', 'original_in_transit', 'original_received', 'inspection_passed', 'inspection_failed', 'replacement_pending', 'replacement_shipped', 'completed'] },
  { label: 'Approved', statuses: ['approved', 'pickup_scheduled', 'original_in_transit', 'original_received', 'inspection_passed', 'replacement_pending', 'replacement_shipped', 'completed'] },
  { label: 'Pickup scheduled', statuses: ['pickup_scheduled', 'original_in_transit', 'original_received', 'inspection_passed', 'inspection_failed', 'replacement_pending', 'replacement_shipped', 'completed'] },
  { label: 'Product received', statuses: ['original_received', 'inspection_passed', 'inspection_failed', 'replacement_pending', 'replacement_shipped', 'completed'] },
  { label: 'Replacement processing', statuses: ['replacement_pending', 'replacement_shipped', 'completed'] },
  { label: 'Completed', statuses: ['completed'] },
];

function requestStageIndex(status, type) {
  const stageByStatus = type === 'return'
    ? { requested: 0, under_review: 1, approved: 2, pickup_scheduled: 3, in_transit: 3, received: 4, inspection_passed: 4, inspection_failed: 4, refund_pending: 5, completed: 6 }
    : { requested: 0, under_review: 1, approved: 2, pickup_scheduled: 3, original_in_transit: 3, original_received: 4, inspection_passed: 4, inspection_failed: 4, replacement_pending: 5, replacement_shipped: 5, completed: 6 };
  return stageByStatus[status] ?? -1;
}

function requestStageDate(request, index, type, current) {
  const dateByStage = type === 'return'
    ? [request.requestedAt || request.createdAt, request.reviewedAt, request.approvedAt, null, request.receivedAt, null, request.completedAt]
    : [request.requestedAt || request.createdAt, request.reviewedAt, request.reviewedAt, null, request.originalReceivedAt, request.replacementShippedAt, request.completedAt];
  return dateByStage[index] || (index === current ? request.updatedAt : null);
}

function RequestTimeline({ request, type }) {
  const stages = type === 'return' ? returnTimelineStages : exchangeTimelineStages;
  const current = requestStageIndex(request.status, type);
  const exceptional = ['rejected', 'cancelled'].includes(request.status);
  return <ol className={`request-progress request-timeline${exceptional ? ' has-exception' : ''}`} aria-label={`${type} request progress`}>
    {stages.map(({ label }, index) => {
      const date = requestStageDate(request, index, type, current);
      const complete = !exceptional && current >= 0 && index < current;
      const active = !exceptional && index === current;
      return <li className={`${complete ? 'is-complete' : ''}${active ? ' is-current' : ''}`} key={label}>
        <span>{complete ? <Check size={13} aria-hidden="true" /> : index + 1}</span>
        <strong>{label}</strong>
        <small>{date ? formatDate(date) : 'Awaiting update'}</small>
      </li>;
    })}
    {exceptional && <li className={`is-current is-exception status-${request.status}`}><span>{request.status === 'cancelled' ? <X size={13} /> : '!'}</span><strong>{titleCase(request.status)}</strong><small>{formatDate(request.updatedAt || request.reviewedAt)}</small></li>}
  </ol>;
}

function ReturnRequestDetailsModal({ request, type, order, item, onClose }) {
  const dialogRef = useRef(null);
  useDialogFocus(true, dialogRef, onClose);
  const requestNumber = type === 'return' ? request.returnNumber : request.exchangeNumber;
  const orderAmount = order?.totalAmount != null ? formatPrice(order.totalAmount, order.currency) : '';
  const refundAmount = request.refund?.amount != null ? formatPrice(request.refund.amount, request.refund.currency || order?.currency) : '';

  return <div className="modal-backdrop return-details-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialogRef} className="return-details-modal" role="dialog" aria-modal="true" aria-labelledby="return-details-title">
      <header>
        <div><span className="eyebrow">{requestNumber || `${titleCase(type)} request`}</span><h2 id="return-details-title">{item?.productName || request.productName || request.originalProductName || 'Request details'}</h2></div>
        <button className="icon-button" type="button" aria-label="Close request details" onClick={onClose}><X size={18} /></button>
      </header>
      <div className="return-details-summary">
        {item?.image && <ResponsiveImage src={item.image} alt="" width="72" height="88" sizes="72px" />}
        <div>
          <span className={`status-pill ${statusClass(request.status)}`}>{requestStatusLabel(request.status)}</span>
          <p>{order?.orderNumber || `Order ${String(request.order || '').slice(-8).toUpperCase()}`}</p>
          {order && <small>Ordered {formatDate(order.createdAt)}{orderAmount ? ` · ${orderAmount}` : ''}</small>}
          <small>Requested {formatDate(request.requestedAt || request.createdAt)}</small>
        </div>
      </div>
      <div className="return-details-facts">
        <div><span>Request type</span><strong>{titleCase(type)}</strong></div>
        <div><span>Reason</span><strong>{titleCase(request.reason || 'Not provided')}</strong></div>
        {request.quantity != null && <div><span>Quantity</span><strong>{request.quantity}</strong></div>}
        {item?.lineTotal != null && <div><span>Purchase amount</span><strong>{formatPrice(item.lineTotal, order?.currency)}</strong></div>}
        {request.refund?.status && <div><span>Refund status</span><strong>{titleCase(request.refund.status)}{refundAmount ? ` · ${refundAmount}` : ''}</strong></div>}
        {request.priceDifferenceStatus && request.priceDifferenceStatus !== 'not_applicable' && <div><span>Price adjustment</span><strong>{titleCase(request.priceDifferenceStatus)}</strong></div>}
      </div>
      {request.reasonDetails && <p className="return-details-description">{request.reasonDetails}</p>}
      <RequestTimeline request={request} type={type} />
      {request.rejectionReason && <p className="return-request-update">{request.rejectionReason}</p>}
      {request.pickupTrackingNumber && <p className="return-request-update">Pickup tracking: {request.pickupCarrier ? `${request.pickupCarrier} · ` : ''}{request.pickupTrackingNumber}</p>}
      {request.replacementTrackingNumber && <p className="return-request-update">Replacement tracking: {request.replacementCarrier ? `${request.replacementCarrier} · ` : ''}{request.replacementTrackingNumber}</p>}
      {request.evidenceImages?.length > 0 && <div className="return-details-images" aria-label="Submitted product photos">{request.evidenceImages.map((image) => <img key={image.publicId || image.url} src={image.url} alt="Return request evidence" />)}</div>}
    </section>
  </div>;
}

export function ReturnExchangePage() {
  const [query] = useSearchParams();
  const [requestFilter, setRequestFilter] = useState('all');
  const [requestSearch, setRequestSearch] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [orders, setOrders] = useState([]);
  const [requests, setRequests] = useState([]);
  const [exchanges, setExchanges] = useState([]);
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState('');
  const productsLoadedRef = useRef(false);
  const productsRequestRef = useRef(null);
  const productsControllerRef = useRef(null);
  const [productVariants, setProductVariants] = useState([]);
  const [orderId, setOrderId] = useState(query.get('orderId') || '');
  const [orderItemId, setOrderItemId] = useState(query.get('orderItemId') || '');
  const [type, setType] = useState(query.get('type') === 'exchange' ? 'exchange' : 'return');
  const [quantity, setQuantity] = useState(1);
  const [requestedProductId, setRequestedProductId] = useState('');
  const [requestedVariantId, setRequestedVariantId] = useState('');
  const [variantProductId, setVariantProductId] = useState('');
  const [reason, setReason] = useState('');
  const [reasonDetails, setReasonDetails] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [busyRequest, setBusyRequest] = useState('');
  const [selectedEvidence, setSelectedEvidence] = useState([]);
  const [uploadedEvidence, setUploadedEvidence] = useState([]);
  const evidencePreviewUrls = useRef(new Set());
  const deliveredOrders = useMemo(() => orders.filter((order) => order.orderStatus === 'delivered'), [orders]);
  const orderItems = useMemo(() => deliveredOrders.flatMap((order) => (order.items || []).map((item) => {
    const deadline = order.deliveredAt ? new Date(order.deliveredAt) : null;
    if (deadline && !Number.isNaN(deadline.getTime())) deadline.setDate(deadline.getDate() + RETURN_EXCHANGE_WINDOW_DAYS);
    return {
      key: `${order._id}-${item._id}`,
      order,
      item,
      deadline,
      isEligible: Boolean(deadline && !Number.isNaN(deadline.getTime()) && Date.now() <= deadline.getTime()),
    };
  })), [deliveredOrders]);
  const visibleOrderItems = useMemo(() => {
    const searchText = orderSearch.trim().toLocaleLowerCase();
    return orderItems.filter(({ order, item }) => !searchText || `${order.orderNumber || ''} ${item.productName || ''} ${item.variantName || ''}`.toLocaleLowerCase().includes(searchText));
  }, [orderItems, orderSearch]);
  const selectedOrder = deliveredOrders.find((order) => String(order._id) === String(orderId));
  const selectedItem = selectedOrder?.items?.find((item) => String(item._id) === String(orderItemId));
  const allRequests = [...requests, ...exchanges];
  const completedRequestCount = allRequests.filter((request) => request.status === 'completed').length;
  const pendingRequestCount = allRequests.filter((request) => ['requested', 'under_review'].includes(request.status)).length;
  const approvedRequestCount = allRequests.filter((request) => request.status === 'approved').length;
  const matchesRequestFilter = (request) => {
    if (requestFilter === 'all') return true;
    if (requestFilter === 'pending') return ['requested', 'under_review'].includes(request.status);
    if (requestFilter === 'approved') return ['approved', 'pickup_scheduled', 'in_transit', 'original_in_transit', 'received', 'original_received', 'inspection_passed', 'inspection_failed', 'refund_pending', 'replacement_pending', 'replacement_shipped'].includes(request.status);
    if (requestFilter === 'processing') return ['pickup_scheduled', 'in_transit', 'original_in_transit', 'received', 'original_received', 'inspection_passed', 'inspection_failed', 'refund_pending', 'replacement_pending', 'replacement_shipped'].includes(request.status);
    return request.status === requestFilter;
  };
  const searchRequest = (request, requestType) => {
    const searchText = requestSearch.trim().toLocaleLowerCase();
    if (!searchText) return true;
    const productName = requestType === 'return' ? request.productName : request.originalProductName;
    const linkedOrder = orders.find((order) => String(order._id) === String(request.order));
    return `${request.returnNumber || request.exchangeNumber || ''} ${request.reason || ''} ${productName || ''} ${linkedOrder?.orderNumber || ''}`.toLocaleLowerCase().includes(searchText);
  };

  useEffect(() => () => {
    evidencePreviewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    const controller = productsControllerRef.current;
    productsControllerRef.current = null;
    productsRequestRef.current = null;
    controller?.abort();
  }, []);

  const loadExchangeProducts = useCallback(() => {
    if (productsLoadedRef.current) return Promise.resolve();
    if (productsRequestRef.current) return productsRequestRef.current;

    setProductsLoading(true);
    setProductsError('');
    const controller = new AbortController();
    productsControllerRef.current = controller;
    productsRequestRef.current = catalogApi.products({ page: 1, limit: 100, sort: 'newest' }, controller.signal)
      .then((productData) => {
        if (!controller.signal.aborted) {
          setProducts(productData.products || []);
          productsLoadedRef.current = true;
        }
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setProductsError(normalizeApiError(requestError).message);
      })
      .finally(() => {
        if (productsControllerRef.current === controller) {
          productsControllerRef.current = null;
          productsRequestRef.current = null;
          setProductsLoading(false);
        }
      });
    return productsRequestRef.current;
  }, []);

  const load = useCallback(async () => {
    try {
      const [orderData, returnData, exchangeData] = await Promise.all([
        customerApi.orders({ page: 1, limit: 100 }),
        customerApi.returns({ page: 1, limit: 50 }),
        customerApi.exchanges({ page: 1, limit: 50 }),
      ]);
      setOrders(orderData.orders || []);
      setRequests(returnData.requests || returnData.returnRequests || returnData.returns || returnData.items || []);
      setExchanges(exchangeData.requests || exchangeData.exchangeRequests || exchangeData.exchanges || exchangeData.items || []);
      const firstDelivered = (orderData.orders || []).find((order) => order.orderStatus === 'delivered');
      const chosenOrderId = query.get('orderId') || firstDelivered?._id || '';
      setOrderId(chosenOrderId);
      const chosenOrder = (orderData.orders || []).find((order) => String(order._id) === String(chosenOrderId));
      const chosenItemId = query.get('orderItemId') || chosenOrder?.items?.[0]?._id || '';
      setOrderItemId(chosenItemId);
      if (query.get('type') === 'exchange') setType('exchange');
    } catch (requestError) {
      setOrders([]);
      setRequests([]);
      setExchanges([]);
      setError(normalizeApiError(requestError).message);
    }
    finally { setLoading(false); }
  }, [query]);
  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  useEffect(() => {
    if (type !== 'exchange') return undefined;
    const timer = window.setTimeout(() => { void loadExchangeProducts(); }, 0);
    return () => window.clearTimeout(timer);
  }, [type, loadExchangeProducts]);

  useEffect(() => {
    if (type !== 'exchange' || !requestedProductId) return undefined;
    const product = products.find((item) => String(item._id) === String(requestedProductId));
    if (!product?.slug) return undefined;
    const controller = new AbortController();
    catalogApi.product(product.slug, controller.signal).then((response) => {
      const variants = response.product?.variants || [];
      setProductVariants(variants);
      setVariantProductId(String(requestedProductId));
      setRequestedVariantId(variants.length === 1 ? String(variants[0]._id) : '');
    }).catch(() => { if (!controller.signal.aborted) { setProductVariants([]); setVariantProductId(String(requestedProductId)); } });
    return () => controller.abort();
  }, [type, requestedProductId, products]);

  const submit = async (event) => {
    event.preventDefault();
    if (!selectedOrder || !selectedItem) { toast.error('Choose a delivered order and a purchased item.'); return; }
    if (!orderItems.some((entry) => String(entry.order._id) === String(selectedOrder._id) && String(entry.item._id) === String(selectedItem._id) && entry.isEligible)) {
      toast.error('This item is outside the return and exchange window. Please contact support if you need help.');
      return;
    }
    if (!(type === 'return' ? returnReasons : exchangeReasons).includes(reason)) { toast.error('Choose a reason for this request.'); return; }
    if (type === 'exchange' && !requestedProductId) { toast.error('Choose the replacement piece you would like.'); return; }
    if (type === 'exchange' && productVariants.length && !requestedVariantId) { toast.error('Choose the replacement piece option.'); return; }
    setSubmitting(true);
    try {
      let evidenceImages = uploadedEvidence;
      if (type === 'return' && selectedEvidence.length) {
        evidenceImages = await customerApi.uploadReturnEvidence(selectedEvidence.map(({ file }) => file));
        setUploadedEvidence(evidenceImages);
        selectedEvidence.forEach(({ previewUrl }) => {
          URL.revokeObjectURL(previewUrl);
          evidencePreviewUrls.current.delete(previewUrl);
        });
        setSelectedEvidence([]);
      }
      const common = {
        orderId: String(selectedOrder._id),
        orderItemId: String(selectedItem._id),
        quantity: Number(quantity),
        reason,
        ...(reasonDetails.trim() ? { reasonDetails: reasonDetails.trim() } : {}),
      };
      if (type === 'return') await customerApi.createReturn({ ...common, ...(evidenceImages.length ? { evidenceImages } : {}) });
      else await customerApi.createExchange({ ...common, requestedProductId, ...(requestedVariantId ? { requestedVariantId } : {}) });
      toast.success(type === 'return' ? 'Your return request has been submitted.' : 'Your exchange request has been submitted.');
      setReason(''); setReasonDetails('');
      setUploadedEvidence([]);
      await load();
    } catch (requestError) { toast.error(normalizeApiError(requestError).message); }
    finally { setSubmitting(false); }
  };

  const cancelRequest = async (request, requestType) => {
    if (!window.confirm(`Cancel this ${requestType} request?`)) return;
    setBusyRequest(String(request._id));
    try {
      const updated = requestType === 'return'
        ? await customerApi.cancelReturn(request._id)
        : await customerApi.cancelExchange(request._id);
      const updateList = (current) => current.map((item) => String(item._id) === String(updated._id) ? updated : item);
      if (requestType === 'return') setRequests(updateList);
      else setExchanges(updateList);
      toast.success(`${titleCase(requestType)} request cancelled.`);
    } catch (requestError) {
      toast.error(normalizeApiError(requestError).message);
    } finally {
      setBusyRequest('');
    }
  };

  const beginRequest = (entry, requestType) => {
    setOrderId(String(entry.order._id));
    setOrderItemId(String(entry.item._id));
    setQuantity(1);
    setType(requestType);
    setReason('');
    setRequestedProductId('');
    setRequestedVariantId('');
    document.getElementById('returns-request-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const addEvidence = (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const invalidFile = files.find((file) => !validTypes.includes(file.type) || file.size > 2 * 1024 * 1024);
    if (invalidFile) {
      toast.error('Choose JPG, PNG or WebP images no larger than 2 MB each.');
      return;
    }
    if (files.length + selectedEvidence.length + uploadedEvidence.length > 5) {
      toast.error('You can attach up to 5 images to a return request.');
      return;
    }
    const additions = files.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      evidencePreviewUrls.current.add(previewUrl);
      return { file, previewUrl };
    });
    setSelectedEvidence((current) => [...current, ...additions]);
  };

  const removeEvidence = (previewUrl) => {
    URL.revokeObjectURL(previewUrl);
    evidencePreviewUrls.current.delete(previewUrl);
    setSelectedEvidence((current) => current.filter((entry) => entry.previewUrl !== previewUrl));
  };

  const renderRequestCards = (items, requestType) => {
    const filteredItems = items.filter((request) => matchesRequestFilter(request) && searchRequest(request, requestType));
    return filteredItems.length
    ? filteredItems.map((request) => {
      const productName = requestType === 'return' ? request.productName : request.originalProductName;
      const requestNumber = requestType === 'return' ? request.returnNumber : request.exchangeNumber;
      const linkedOrder = orders.find((order) => String(order._id) === String(request.order));
      const linkedItem = linkedOrder?.items?.find((item) => String(item._id) === String(request.orderItemId));
      const refundStatus = requestType === 'return' ? request.refund?.status : '';
      return <article className="return-request-card" key={request._id}>
        <header className="return-request-card-heading">
          <div className="return-request-product">
            {linkedItem?.image ? <ResponsiveImage src={linkedItem.image} alt="" loading="lazy" decoding="async" width="56" height="68" sizes="52px" /> : <span className="return-request-image-placeholder"><PackageCheck size={19} aria-hidden="true" /></span>}
            <div><span className="eyebrow">{requestNumber || `${titleCase(requestType)} request`}</span><h3>{productName || linkedItem?.productName || 'Order item'}</h3><p>{linkedOrder?.orderNumber || `Order ${String(request.order || '').slice(-8).toUpperCase()}`}</p></div>
          </div>
          <span className={`status-pill ${statusClass(request.status)}`}>{requestStatusLabel(request.status)}</span>
        </header>
        <div className="return-request-meta">
          <span>Requested {formatDate(request.requestedAt || request.createdAt)}</span>
          {linkedOrder && <span>Purchased {formatDate(linkedOrder.createdAt)}</span>}
          {linkedItem?.lineTotal != null && <span>Item amount {formatPrice(linkedItem.lineTotal, linkedOrder?.currency)}</span>}
          {linkedOrder?.totalAmount != null && <span>Order total {formatPrice(linkedOrder.totalAmount, linkedOrder.currency)}</span>}
          <span>{titleCase(request.reason || 'Reason not provided')} · Qty {request.quantity}</span>
        </div>
        {refundStatus && <p className={`return-request-refund${refundStatus === 'processed' ? ' is-complete' : ''}`}><span>Refund update</span><strong>{titleCase(refundStatus)}</strong></p>}
        {requestType === 'exchange' && request.priceDifferenceStatus && request.priceDifferenceStatus !== 'not_applicable' && <p className="return-request-refund"><span>Price adjustment</span><strong>{titleCase(request.priceDifferenceStatus)}</strong></p>}
        <div className="return-request-actions">
          <button type="button" className="return-view-details" onClick={() => setSelectedRequest({ request, type: requestType })}>View details <ArrowRight size={14} /></button>
          {['requested', 'under_review'].includes(request.status) && <button className="remove-text" type="button" disabled={busyRequest === String(request._id)} onClick={() => void cancelRequest(request, requestType)}>{busyRequest === String(request._id) ? 'Cancelling…' : 'Cancel request'}</button>}
        </div>
      </article>;
    })
    : <p className="return-empty-note">{items.length ? `No ${requestType} requests match this status.` : `Your ${requestType} requests will appear here once submitted.`}</p>;
  };

  return <div className="page-wrap return-exchange-page">
    <nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/account">My account</Link><span>/</span><span aria-current="page">Returns &amp; Exchanges</span></nav>
    <header className="account-story-page-header">
      <div><span className="eyebrow">YOUR NISHREE STORY</span><h1>Returns &amp; Exchanges</h1><p>Manage your return and exchange requests with ease.</p></div>
      <Link className="button button-outline addresses-add-button" to="/account/support">Contact support <ArrowRight size={15} aria-hidden="true" /></Link>
    </header>

    <section className="returns-summary-grid" aria-label="Returns and exchanges summary">
      <article><span className="returns-summary-icon"><PackageCheck size={19} aria-hidden="true" /></span><strong>{loading ? '—' : allRequests.length}</strong><span>Total requests</span></article>
      <article><span className="returns-summary-icon"><Clock3 size={19} aria-hidden="true" /></span><strong>{loading ? '—' : pendingRequestCount}</strong><span>Pending requests</span></article>
      <article><span className="returns-summary-icon"><Check size={19} aria-hidden="true" /></span><strong>{loading ? '—' : approvedRequestCount}</strong><span>Approved requests</span></article>
      <article><span className="returns-summary-icon"><Check size={19} aria-hidden="true" /></span><strong>{loading ? '—' : completedRequestCount}</strong><span>Completed returns</span></article>
    </section>

    <section className="returns-overview" aria-labelledby="returns-how-title">
      <div className="returns-section-heading"><div><span className="eyebrow">A clear, considered process</span><h2 id="returns-how-title">How it works</h2></div><Link to="/policies/returns">Read the return policy <ArrowRight size={14} /></Link></div>
      <div className="returns-process-grid">
        <article><span>01</span><div><PackageCheck size={20} aria-hidden="true" /><h3>Choose an order</h3><p>Select an eligible delivered item from your order history.</p></div></article>
        <article><span>02</span><div><Camera size={20} aria-hidden="true" /><h3>Tell us what happened</h3><p>Choose a reason, add details and include photos for a return if helpful.</p></div></article>
        <article><span>03</span><div><Clock3 size={20} aria-hidden="true" /><h3>Follow your request</h3><p>Review decisions, pickup and refund or replacement updates in your account.</p></div></article>
      </div>
    </section>

    {loading ? <LoadingState label="Checking your orders and requests…" /> : error ? <ErrorState message={error} onRetry={() => { setLoading(true); setError(''); void load(); }} /> : <>
      <section className="returns-orders-section" aria-labelledby="eligible-orders-title">
        <div className="returns-section-heading"><div><span className="eyebrow">Your recent deliveries</span><h2 id="eligible-orders-title">Eligible orders</h2><p>Requests are available for seven days after delivery. The store confirms eligibility when you submit.</p></div><span className="returns-count">{orderItems.filter((entry) => entry.isEligible).length} eligible item{orderItems.filter((entry) => entry.isEligible).length === 1 ? '' : 's'}</span></div>
        <label className="returns-order-search"><Search size={16} aria-hidden="true" /><input type="search" value={orderSearch} onChange={(event) => setOrderSearch(event.target.value)} placeholder="Search orders or sarees" aria-label="Search delivered orders or sarees" /></label>
        {visibleOrderItems.length ? <div className="returns-order-grid">{visibleOrderItems.map(({ key, order, item, deadline, isEligible }) => <article className="returns-order-card" key={key}>
          <div className="returns-order-product">
            {item.image ? <ResponsiveImage pictureClassName="returns-order-image" src={item.image} alt="" loading="lazy" decoding="async" width="76" height="90" sizes="76px" /> : <span className="returns-order-image-placeholder"><PackageCheck size={24} aria-hidden="true" /></span>}
            <div><span className="eyebrow">{order.orderNumber || 'Order'} · {String(order._id).slice(-8).toUpperCase()}</span><h3>{item.productName}</h3>{item.variantName && <p>{item.variantName}</p>}</div>
          </div>
          <div className="returns-order-meta">
            <span><CalendarDays size={15} aria-hidden="true" /> Purchased {formatDate(order.createdAt)}</span>
            <span><PackageCheck size={15} aria-hidden="true" /> Delivered {formatDate(order.deliveredAt)}</span>
            <span className={isEligible ? 'is-eligible' : 'is-expired'}>{isEligible ? <Check size={15} aria-hidden="true" /> : <Clock3 size={15} aria-hidden="true" />}{deadline ? `${isEligible ? 'Request by' : 'Request window ended'} ${formatDate(deadline)}` : 'Delivery date unavailable'}</span>
          </div>
          {isEligible ? <div className="returns-order-actions"><button type="button" onClick={() => beginRequest({ order, item }, 'return')}>Request return <ArrowRight size={14} /></button><button type="button" onClick={() => beginRequest({ order, item }, 'exchange')}>Request exchange <ArrowRight size={14} /></button></div> : <p className="returns-order-expired">This item is outside the request window. <Link to="/account/support">Contact support</Link> if you need help.</p>}
        </article>)}</div> : orderItems.length ? <p className="quiet-note">No delivered orders match your search.</p> : <div className="returns-no-orders"><PackageCheck size={25} aria-hidden="true" /><h3>No delivered orders yet</h3><p>When an order is delivered, you can start a return or exchange request here.</p><Link className="button button-outline" to="/account/orders">View your orders <ArrowRight size={14} /></Link></div>}
      </section>

      <section className="returns-request-section" id="returns-request-form" aria-labelledby="returns-request-title">
        <div className="returns-section-heading"><div><span className="eyebrow">We are here to help</span><h2 id="returns-request-title">Start a request</h2><p>Choose the delivered item and give us a few details. We will confirm your request with the store.</p></div></div>
        <div className="request-tabs" role="tablist" aria-label="Request type">
          <button type="button" role="tab" aria-selected={type === 'return'} className={type === 'return' ? 'is-active' : ''} onClick={() => setType('return')}>Request a return</button>
          <button type="button" role="tab" aria-selected={type === 'exchange'} className={type === 'exchange' ? 'is-active' : ''} onClick={() => setType('exchange')}>Request an exchange</button>
        </div>
        <form className="request-form returns-request-form" onSubmit={submit}>
          <div className="form-two-columns">
            <label>Delivered order<select required value={orderId} onChange={(event) => { setOrderId(event.target.value); setOrderItemId(''); setQuantity(1); }}><option value="">Choose an order</option>{deliveredOrders.map((order) => <option key={order._id} value={order._id}>{order.orderNumber || String(order._id).slice(-8)} · delivered {formatDate(order.deliveredAt)}</option>)}</select></label>
            <label>Product from this order<select required value={orderItemId} onChange={(event) => { setOrderItemId(event.target.value); setQuantity(1); }} disabled={!selectedOrder}><option value="">Choose an item</option>{selectedOrder?.items?.map((item) => <option value={item._id} key={item._id}>{item.productName} · quantity {item.quantity}</option>)}</select></label>
          </div>
          {selectedItem && <div className="form-two-columns"><label>Quantity to {type === 'return' ? 'return' : 'exchange'}<input type="number" min="1" max={selectedItem.quantity} value={quantity} onChange={(event) => setQuantity(Math.max(1, Math.min(selectedItem.quantity, Number(event.target.value) || 1)))} required /></label><p className="returns-selected-note">Selected item: <strong>{selectedItem.productName}</strong>{selectedOrder?.orderNumber && <span> · {selectedOrder.orderNumber}</span>}</p></div>}
          {type === 'exchange' && <>
            <label>Replacement product<select required value={requestedProductId} disabled={productsLoading || Boolean(productsError)} onChange={(event) => { setRequestedProductId(event.target.value); setRequestedVariantId(''); }}><option value="">{productsLoading ? 'Loading the available collection…' : 'Choose from the available collection'}</option>{products.map((product) => <option value={product._id} key={product._id}>{product.name}</option>)}</select></label>
            {productsError && <p className="field-error" role="alert">Replacement pieces could not be loaded. <button type="button" className="text-link" onClick={() => void loadExchangeProducts()}>Try again</button> {productsError}</p>}
            {variantProductId === String(requestedProductId) && productVariants.length > 0 && <label>Available colour / size / option<select required value={requestedVariantId} onChange={(event) => setRequestedVariantId(event.target.value)}><option value="">Choose an available option</option>{productVariants.map((variant) => <option key={variant._id} value={variant._id}>{variant.name}{variant.color ? ` · ${variant.color}` : ''}{variant.blouseOption ? ` · ${titleCase(variant.blouseOption)}` : ''}</option>)}</select></label>}
          </>}
          <label>{type === 'return' ? 'Return reason' : 'Exchange reason'}<select required value={reason} onChange={(event) => setReason(event.target.value)}><option value="">Choose a reason</option>{(type === 'return' ? returnReasons : exchangeReasons).map((item) => <option value={item} key={item}>{titleCase(item)}</option>)}</select></label>
          <label>Additional comments <span className="optional-label">Optional</span><textarea rows={4} maxLength={1500} value={reasonDetails} onChange={(event) => setReasonDetails(event.target.value)} placeholder="Share any details that will help us review your request." /></label>
          {type === 'return' && <div className="returns-evidence-field">
            <div><strong>Product photos</strong><span className="optional-label">Optional · up to 5 JPG, PNG or WebP images, 2 MB each</span></div>
            <label className="returns-upload-button"><Upload size={16} aria-hidden="true" /> Add photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addEvidence} disabled={selectedEvidence.length + uploadedEvidence.length >= 5} /></label>
            {(selectedEvidence.length > 0 || uploadedEvidence.length > 0) && <div className="returns-evidence-previews">{uploadedEvidence.map((image) => <span className="returns-evidence-preview" key={image.publicId || image.url}><img src={image.url} alt="Uploaded return evidence" /><small>Attached</small></span>)}{selectedEvidence.map(({ file, previewUrl }) => <span className="returns-evidence-preview" key={previewUrl}><img src={previewUrl} alt={`Preview of ${file.name}`} /><button type="button" aria-label={`Remove ${file.name}`} onClick={() => removeEvidence(previewUrl)}><X size={13} /></button></span>)}</div>}
          </div>}
          <button className="button button-primary" type="submit" disabled={submitting || !deliveredOrders.length}>{submitting ? 'Submitting request…' : type === 'return' ? 'Submit return request' : 'Submit exchange request'} <ArrowRight size={15} /></button>
          {!deliveredOrders.length && <p className="quiet-note">Only delivered orders can be submitted for a return or exchange.</p>}
        </form>
      </section>

      <section className="returns-tracking-section" aria-labelledby="returns-tracking-title">
        <div className="returns-section-heading"><div><span className="eyebrow">Updates, all in one place</span><h2 id="returns-tracking-title">Track your requests</h2><p>Milestone dates appear when they are recorded by the store.</p></div></div>
        <label className="returns-request-search"><Search size={16} aria-hidden="true" /><input type="search" value={requestSearch} onChange={(event) => setRequestSearch(event.target.value)} placeholder="Search by order, product or request" aria-label="Search return and exchange requests" /></label>
        <div className="return-status-tabs" role="tablist" aria-label="Filter return and exchange requests">{returnStatusFilters.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={requestFilter === key} className={requestFilter === key ? 'is-active' : ''} onClick={() => setRequestFilter(key)}>{label}</button>)}</div>
        <div className="returns-requests-grid">
          <section><h3>Returns</h3>{renderRequestCards(requests, 'return')}</section>
          <section><h3>Exchanges</h3>{renderRequestCards(exchanges, 'exchange')}</section>
        </div>
      </section>

      <section className="returns-information-section" aria-labelledby="returns-information-title">
        <div className="returns-section-heading"><div><span className="eyebrow">Good to know</span><h2 id="returns-information-title">Returns, exchanges &amp; refunds</h2></div></div>
        <div className="returns-information-grid">
          <article><h3>Return policy</h3><p>Start a return request within seven days of delivery. The store reviews each request and confirms eligibility before arranging next steps.</p><Link to="/policies/returns">View full policy <ArrowRight size={13} /></Link></article>
          <article><h3>Exchange policy</h3><p>Exchange requests are reviewed against your delivered order and the availability of the replacement product or option.</p><Link to="/policies/returns">View exchange details <ArrowRight size={13} /></Link></article>
          <article><h3>Refund information</h3><p>Refund processing begins after an approved return is received and reviewed. Check your order details for payment updates.</p><Link to="/policies/refunds">View refund information <ArrowRight size={13} /></Link></article>
        </div>
        <div className="returns-faq">
          <details><summary>How long do I have to make a request?</summary><p>Submit your request within seven days of delivery. Final eligibility is checked by the store when you submit.</p></details>
          <details><summary>When will my refund or replacement arrive?</summary><p>Timing depends on review, pickup and inspection. We show the dates and updates recorded by the store in your request timeline.</p></details>
          <details><summary>What if my item is damaged or the return window has passed?</summary><p>Add clear product photos to a return request, or <Link to="/account/support">contact support</Link> if your item is not currently eligible.</p></details>
        </div>
        <div className="returns-support-card"><div><span className="eyebrow">Need a hand?</span><h3>We are happy to help.</h3><p>Our team can answer questions about an order, eligibility or a request already in progress.</p></div><Link className="button button-outline" to="/account/support">Contact support <ArrowRight size={14} /></Link></div>
      </section>
    </>}
    {selectedRequest && <ReturnRequestDetailsModal request={selectedRequest.request} type={selectedRequest.type} order={orders.find((order) => String(order._id) === String(selectedRequest.request.order))} item={orders.find((order) => String(order._id) === String(selectedRequest.request.order))?.items?.find((item) => String(item._id) === String(selectedRequest.request.orderItemId))} onClose={() => setSelectedRequest(null)} />}
  </div>;
}
