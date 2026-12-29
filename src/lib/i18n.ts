import { useEffect, useState } from 'react';

/**
 * UI locale for the FS Marketing workspace.
 *
 * English is the default for every visitor. A Chinese preference is only used
 * when the user explicitly switches it (persisted in localStorage).
 */
export type Locale = 'en' | 'zh';

const STORAGE_KEY = 'fsmarketing.locale';

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'zh') return 'zh';
  } catch {
    /* storage unavailable */
  }
  return 'en';
}

let current: Locale = initialLocale();
const listeners = new Set<() => void>();

function syncDocument() {
  try {
    document.documentElement.lang = current === 'zh' ? 'zh-CN' : 'en';
  } catch {
    /* no document */
  }
}
syncDocument();

export function getLocale(): Locale {
  return current;
}

export function setLocale(next: Locale) {
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* storage unavailable */
  }
  syncDocument();
  listeners.forEach((fn) => fn());
}

/** Return the copy for the active locale. English is the default. */
export function t(en: string, zh: string): string {
  return current === 'zh' ? zh : en;
}

/** Subscribe a component to locale changes. */
export function useLocale(): Locale {
  const [, force] = useState(0);
  useEffect(() => {
    const notify = () => force((n) => n + 1);
    listeners.add(notify);
    return () => {
      listeners.delete(notify);
    };
  }, []);
  return current;
}
