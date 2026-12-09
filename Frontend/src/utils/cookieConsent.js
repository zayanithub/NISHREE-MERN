export const COOKIE_CONSENT_STORAGE_KEY = 'nishree-cookie-consent-v1';
export const COOKIE_CONSENT_CHANGE_EVENT = 'nishree:cookie-consent-change';

export function readCookieConsent(storageKey = COOKIE_CONSENT_STORAGE_KEY) {
  if (!storageKey || typeof window === 'undefined') return null;

  let serialized;
  try {
    serialized = window.localStorage.getItem(storageKey);
  } catch (error) {
    console.warn('Cookie consent preferences could not be read:', error.message);
    return null;
  }
  if (!serialized) return null;

  try {
    const consent = JSON.parse(serialized);
    if (consent && typeof consent === 'object' && !Array.isArray(consent)) return consent;
    console.warn('Saved cookie consent preferences have an invalid format.');
  } catch (error) {
    console.warn('Saved cookie consent preferences could not be parsed:', error.message);
  }
  return null;
}

export function writeCookieConsent(consent, storageKey = COOKIE_CONSENT_STORAGE_KEY) {
  if (!storageKey || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(consent));
  } catch (error) {
    console.warn('Cookie consent preferences could not be saved:', error.message);
  }
}

export function dispatchCookieConsentChange(consent) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_CHANGE_EVENT, { detail: consent }));
}
