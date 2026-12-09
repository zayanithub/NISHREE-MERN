import { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import {
  COOKIE_CONSENT_CHANGE_EVENT,
  readCookieConsent,
} from '../utils/cookieConsent';

const ThemeContext = createContext(null);
const THEME_STORAGE_KEY = 'nishree-theme';

function getInitialTheme() {
  const consent = readCookieConsent();
  if (consent?.preferences !== true) return 'light';
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch (error) {
    console.warn('Saved theme preference could not be read:', error.message);
    return 'light';
  }
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(getInitialTheme);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try {
      if (readCookieConsent()?.preferences === true) {
        window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      } else {
        window.localStorage.removeItem(THEME_STORAGE_KEY);
      }
    } catch (error) {
      console.warn('Theme preference could not be updated:', error.message);
    }
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) {
      themeColor.content = theme === 'dark' ? '#171412' : '#FAF6F0';
    }
  }, [theme]);

  useEffect(() => {
    const syncThemeConsent = (event) => {
      try {
        if (event.detail?.preferences === true) {
          window.localStorage.setItem(THEME_STORAGE_KEY, theme);
        } else {
          window.localStorage.removeItem(THEME_STORAGE_KEY);
        }
      } catch (error) {
        console.warn('Theme consent preference could not be applied:', error.message);
      }
    };
    window.addEventListener(COOKIE_CONSENT_CHANGE_EVENT, syncThemeConsent);
    return () => window.removeEventListener(COOKIE_CONSENT_CHANGE_EVENT, syncThemeConsent);
  }, [theme]);

  const value = { theme, toggleTheme: () => setTheme((current) => current === 'dark' ? 'light' : 'dark') };
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function ThemeToggle({ variant = 'desktop' }) {
  const { theme, toggleTheme } = useTheme();
  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  const Icon = theme === 'dark' ? Moon : Sun;

  return (
    <button
      className={`theme-toggle theme-toggle--${variant}${theme === 'dark' ? ' is-dark' : ' is-light'}`}
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle color theme"
      aria-pressed={theme === 'dark'}
      title={`Switch to ${nextTheme} mode`}
    >
      <span className="theme-toggle-handle">
        <Icon size={variant === 'mobile' ? 16 : 15} aria-hidden="true" />
      </span>
      {variant === 'desktop' && <span>{theme === 'dark' ? 'Dark' : 'Light'}</span>}
    </button>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider.');
  return context;
}
