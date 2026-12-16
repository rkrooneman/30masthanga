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
 * `openReminderSettings()` calls `window.openReminderSettings()`, a function
 * injected by the native wrapper (android-browser-helper / JavascriptInterface)
 * when running inside the TWA. Outside a TWA that function is undefined; the
 * feature-detect handles that silently. Never throws.
 *
 * === Pattern ===
 * Mirrors reviewPrompt.ts exactly: a named storage-key constant, every
 * localStorage access wrapped in try/catch, and graceful defaults on any
 * failure. The callable-bridge shape matches the `window.requestReview` pattern
 * already established in reviewPrompt.ts.
 */

const ANDROID_CONTEXT_KEY = 'ashtanga30.androidContext';

/** Query-param name the native TWA wrapper appends to the launch URL. */
const ANDROID_QUERY_PARAM = 'android';

/**
 * The shape of `window` inside a TWA where the native wrapper has injected the
 * reminder-settings bridge via a JavascriptInterface or android-browser-helper
 * postMessage hook.
 */
interface AndroidBridgeWindow {
  openReminderSettings?: () => void;
}

/** Narrow `window` to the Android bridge shape without using `any`. */
function androidBridgeWindow(): AndroidBridgeWindow {
  return window as unknown as AndroidBridgeWindow;
}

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
 * Calls `window.openReminderSettings()`, which the native TWA wrapper injects
 * via a JavascriptInterface. Outside the TWA this function is undefined; the
 * feature-detect handles that silently. Never throws.
 *
 * The web app does NOT implement notifications, scheduling, or permission
 * prompts. All reminder logic lives in the native wrapper; this is only the
 * entry-point call.
 */
export function openReminderSettings(): void {
  try {
    const win = androidBridgeWindow();
    if (typeof win.openReminderSettings === 'function') {
      win.openReminderSettings();
    }
  } catch {
    /* native bridge unavailable - ignore */
  }
}
