/**
 * useTheme — a small hook that holds the user's appearance preference and
 * applies it to the document root as `data-theme`.
 *
 * Three-way preference: 'light' | 'dark' | 'system' (default).
 *   - 'system'  sets data-theme='system'; the CSS media query handles the rest.
 *   - 'dark'    sets data-theme='dark'.
 *   - 'light'   sets data-theme='light'.
 *
 * The CSS in index.css also covers :root:not([data-theme]) so the very first
 * paint (before this hook runs) already follows the OS — no flash of wrong theme.
 *
 * Usage:
 *   const [theme, setTheme] = useTheme();
 */

import { useEffect, useState } from 'react';
import {
  type ThemePreference,
  loadThemePreference,
  saveThemePreference,
} from './preferences';

export type { ThemePreference };

export function useTheme(): [ThemePreference, (next: ThemePreference) => void] {
  const [preference, setPreferenceState] = useState<ThemePreference>(
    loadThemePreference,
  );

  // Apply data-theme to <html> whenever the preference changes.
  useEffect(() => {
    try {
      document.documentElement.setAttribute('data-theme', preference);
    } catch {
      /* defensive: should never throw in a browser context */
    }
  }, [preference]);

  const setPreference = (next: ThemePreference) => {
    setPreferenceState(next);
    saveThemePreference(next);
  };

  return [preference, setPreference];
}
