import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { defaultStoreSettings, StoreSettingsContext } from './storeSettingsStore';

export function StoreSettingsProvider({ children }) {
  const [settings, setSettings] = useState(defaultStoreSettings);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api.get('/settings', { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setSettings({
          ...defaultStoreSettings,
          ...data.settings,
          welcomeOfferClaimed: Boolean(data.visitorState?.welcomeOfferClaimed),
        });
        setSettingsError('');
      })
      .catch((error) => {
        if (!controller.signal.aborted && error?.name !== 'CanceledError' && error?.code !== 'ERR_CANCELED') {
          console.error('Store settings could not be loaded:', error.message);
          setSettingsError('Store information could not be loaded.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setSettingsLoaded(true);
      });

    return () => {
      controller.abort();
    };
  }, []);
  useEffect(() => {
    const applySettings = (event) => {
      const updatedSettings = event.detail?.settings;
      if (!updatedSettings || typeof updatedSettings !== 'object') return;
      setSettings({ ...defaultStoreSettings, ...updatedSettings, welcomeOfferClaimed: false });
      setSettingsLoaded(true);
      setSettingsError('');
    };
    window.addEventListener('nishree:store-settings-updated', applySettings);
    return () => window.removeEventListener('nishree:store-settings-updated', applySettings);
  }, []);
  const value = useMemo(() => ({
    ...settings,
    storeSettingsLoaded: settingsLoaded,
    storeSettingsError: settingsError,
  }), [settings, settingsLoaded, settingsError]);
  return <StoreSettingsContext.Provider value={value}>{children}</StoreSettingsContext.Provider>;
}
