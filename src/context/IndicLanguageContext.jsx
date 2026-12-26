import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { SUPPORTED_LANGUAGES, LANGUAGE_MAP } from '../utils/indicTransliteration.js';

const IndicLanguageContext = createContext(null);

const STORAGE_KEY_LANG = 'pledge360_indic_lang';
const STORAGE_KEY_ENABLED = 'pledge360_indic_enabled';

function clearGoogleTranslateCookie() {
  try {
    const host = window.location.hostname;
    document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
    if (host) {
      document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=${host};`;
    }
    document.cookie = 'googtrans=/en/en; path=/;';
  } catch {
    // ignore cookie errors
  }
}

export function IndicLanguageProvider({ children }) {
  const [activeLanguage, setActiveLanguageState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LANG);
      if (saved && LANGUAGE_MAP[saved]) return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const [isEnabled, setIsEnabledState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ENABLED);
      if (saved !== null) return saved === 'true';
    } catch {
      // ignore
    }
    return true;
  });

  // Clear any leftover full-page Google Translate cookie so only input fields transliterate
  useEffect(() => {
    if (typeof document === 'undefined') return;
    clearGoogleTranslateCookie();
  }, []);

  const setActiveLanguage = useCallback((langCode) => {
    if (LANGUAGE_MAP[langCode]) {
      setActiveLanguageState(langCode);
      try {
        localStorage.setItem(STORAGE_KEY_LANG, langCode);
      } catch {
        // ignore
      }
      // Input-only mode: do NOT trigger full-page Google Translate
    }
  }, []);

  const setIsEnabled = useCallback((val) => {
    setIsEnabledState(val);
    try {
      localStorage.setItem(STORAGE_KEY_ENABLED, String(val));
    } catch {
      // ignore
    }
  }, []);

  const toggleEnabled = useCallback(() => {
    setIsEnabledState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY_ENABLED, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Global Ctrl+G shortcut to toggle Indic typing on/off
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        toggleEnabled();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleEnabled]);

  const currentLang = LANGUAGE_MAP[activeLanguage] || LANGUAGE_MAP.ta;

  return (
    <IndicLanguageContext.Provider
      value={{
        activeLanguage,
        setActiveLanguage,
        isEnabled,
        setIsEnabled,
        toggleEnabled,
        currentLang,
        supportedLanguages: SUPPORTED_LANGUAGES
      }}
    >
      {children}
    </IndicLanguageContext.Provider>
  );
}

export function useIndicLanguage() {
  const ctx = useContext(IndicLanguageContext);
  if (!ctx) {
    return {
      activeLanguage: 'ta',
      setActiveLanguage: () => {},
      isEnabled: true,
      setIsEnabled: () => {},
      toggleEnabled: () => {},
      currentLang: LANGUAGE_MAP.ta,
      supportedLanguages: SUPPORTED_LANGUAGES
    };
  }
  return ctx;
}
