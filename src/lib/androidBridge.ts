/**
 * androidBridge - minimal web-side bridge between the ashtanga30 web app and
 * the native Android TWA wrapper.
 *
 * === Context detection ===
 * The native wrapper launches the TWA with the query parameter `?android=1`
 * appended to the start URL (e.g. `/app?android=1`). On first load, this
 * module detects that marker, persists it to localStorage under
 * `ashtanga30.androidContext`, and returns true for `isAndroidContext()` on
 * all subsequent loads in that installation -- even after the query string is
 * gone. The flag is never cleared by the web app; uninstalling the native app
 * naturally removes all app storage.
 *
 * Plain-browser and PWA installs never receive the `?android=1` marker, so
 * `isAndroidContext()` stays false there. The localStorage write for the
 * marker is guarded by the query-param check, not by an import.meta.env.DEV
 * guard, so it works identically in production TWA installs.
 *
 * === Reminder settings bridge ===
 * `openReminderSettings()` navigates to the custom deep-link URI
 * `ashtanga30-action://open-reminder-settings`. The native TWA wrapper
 * intercepts this navigation and opens the native reminder settings screen.
 * In a plain browser or PWA the URI goes nowhere, which is harmless. Never
 * throws.
 *
 * === Pattern ===
 * Mirrors reviewPrompt.ts exactly: a named storage-key constant, every
 * localStorage access wrapped in try/catch, and graceful defaults on any
 * failure.
 */

const ANDROID_CONTEXT_KEY = 'ashtanga30.androidContext';

/** Query-param name the native TWA wrapper appends to the launch URL. */
const ANDROID_QUERY_PARAM = 'android';

/** Deep-link URI the native TWA wrapper intercepts to open reminder settings. */
const REMINDER_DEEP_LINK = 'ashtanga30-action://open-reminder-settings';

/**
 * Persist the Android-context flag. Called once on first load when the
 * `?android=1` query param is detected. Silently no-ops if storage is
 * unavailable, matching the preferences.ts and reviewPrompt.ts convention.
 */
export function markAndroidContext(): void {
  try {
    window.localStorage.setItem(ANDROID_CONTEXT_KEY, '1');
  } catch {
    /* storage unavailable - ignore */
  }
}

/**
 * Whether the app is running inside the native Android TWA wrapper.
 *
 * Returns true when EITHER the `?android=1` query param is present in the
 * current URL (the launch moment) OR the flag has been persisted from a
 * previous launch. The flag is written as a side effect when the query param
 * is detected, so subsequent loads without the query param still return true.
 *
 * Returns false in plain browsers and PWA installs where neither the param nor
 * the stored flag is present. Safe on localStorage failure (returns false).
 */
export function isAndroidContext(): boolean {
  // 1. Check the current URL for the launch-time query param.
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get(ANDROID_QUERY_PARAM) === '1') {
      // Persist so future loads (without the param) also return true.
      markAndroidContext();
      return true;
    }
  } catch {
    /* URL parsing failed - fall through to localStorage check */
  }

  // 2. Fall back to the persisted flag from a previous launch.
  try {
    return window.localStorage.getItem(ANDROID_CONTEXT_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Open the native Android reminder settings screen.
 *
 * Navigates to `ashtanga30-action://open-reminder-settings`, a custom
 * deep-link URI that the native TWA wrapper intercepts to launch the reminder
 * settings activity. In a plain browser or PWA the URI goes nowhere, which is
 * harmless. Never throws.
 *
 * The web app does NOT implement notifications, scheduling, or permission
 * prompts. All reminder logic lives in the native wrapper; this is only the
 * entry-point navigation.
 */
export function openReminderSettings(): void {
  try {
    window.location.href = REMINDER_DEEP_LINK;
  } catch {
    /* navigation unavailable - ignore */
  }
}
