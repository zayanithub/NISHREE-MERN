import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { defaultStoreSettings, StoreSettingsContext } from './storeSettingsStore';

export function StoreSettingsProvider({ children }) {
  const [settings, setSettings] = useState(defaultStoreSettings);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const loadSettings = () => {
      api.get('/settings', { signal: controller.signal })
        .then(({ data }) => {
          if (controller.signal.aborted) return;
          setSettings({ ...defaultStoreSettings, ...data.settings });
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
    };

    if ('requestIdleCallback' in window) {
      const idleHandle = window.requestIdleCallback(loadSettings, { timeout: 1500 });
      return () => {
        window.cancelIdleCallback(idleHandle);
        controller.abort();
      };
    }

    const timer = window.setTimeout(loadSettings, 500);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);
  const value = useMemo(() => ({
    ...settings,
    storeSettingsLoaded: settingsLoaded,
    storeSettingsError: settingsError,
  }), [settings, settingsLoaded, settingsError]);
  return <StoreSettingsContext.Provider value={value}>{children}</StoreSettingsContext.Provider>;
}
