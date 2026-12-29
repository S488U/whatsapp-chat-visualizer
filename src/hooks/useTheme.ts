import { useCallback, useEffect, useState } from 'react';
import type { ThemePreference } from '../lib/types';

const STORAGE_KEY = 'wa-color-scheme';

function readStoredTheme(): ThemePreference {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === 'light' || val === 'dark') return val;
  } catch {}
  return 'system';
}

function getSystemScheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyMeta(pref: ThemePreference) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = pref === 'system' ? 'light dark' : pref;
  }
}

export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>(readStoredTheme);
  const [systemScheme, setSystemScheme] = useState<'light' | 'dark'>(getSystemScheme);

  const resolved: 'light' | 'dark' = preference === 'system' ? systemScheme : preference;

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    applyMeta(next);
    try {
      if (next === 'system') {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {}
  }, []);

  /**
   * Two-state quick toggle following Modern Web Guidance:
   * - Targets the opposite of the currently rendered scheme.
   * - If target matches system preference, remove override to follow system again.
   */
  const toggleTheme = useCallback(() => {
    const currentResolved = preference === 'system' ? systemScheme : preference;
    const target: 'light' | 'dark' = currentResolved === 'dark' ? 'light' : 'dark';
    setPreference(target === systemScheme ? 'system' : target);
  }, [preference, systemScheme, setPreference]);

  useEffect(() => {
    applyMeta(preference);
  }, [preference]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      setSystemScheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const next: ThemePreference =
          e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system';
        setPreferenceState(next);
        applyMeta(next);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  return { preference, resolved, systemScheme, setPreference, toggleTheme };
}
