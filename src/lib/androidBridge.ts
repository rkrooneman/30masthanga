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
 * The in-app reminder settings screen lets the user choose a time and weekdays,
 * then hands off to the native Android layer via two deep-link URIs:
 *
 *   Enable:  ashtanga30-action://save-reminder?enabled=1&time=07%3A00&days=1,2,3,4,5,6
 *   Disable: ashtanga30-action://save-reminder?enabled=0
 *
 * Weekday mapping (matching the issue examples where days=1,2,3,4,5,6 is
 * Monday through Saturday): 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday,
 * 5=Friday, 6=Saturday, 7=Sunday. This is NOT Java Calendar order (which uses
 * 1=Sunday). The mapping is documented here and mirrored in tests.
 *
 * The web app collects settings and opens the deep link. The native Android
 * wrapper handles permission, scheduling, notification delivery, and reboot
 * reschedule. The web app never requests notification permission or schedules
 * anything.
 *
 * Settings (enabled, time, days) are persisted locally in localStorage so the
 * reminder screen can restore the user's last choices on re-open.
 *
 * === Pattern ===
 * Mirrors reviewPrompt.ts exactly: a named storage-key constant, every
 * localStorage access wrapped in try/catch, and graceful defaults on any
 * failure.
 */

const ANDROID_CONTEXT_KEY = 'ashtanga30.androidContext';

/** Query-param name the native TWA wrapper appends to the launch URL. */
const ANDROID_QUERY_PARAM = 'android';

/**
 * Deep-link scheme base URI for saving reminder settings.
 * Params: enabled=1|0, time=HH%3AMM (URL-encoded), days=comma-separated list.
 */
const REMINDER_SAVE_BASE = 'ashtanga30-action://save-reminder';

/** localStorage key for the last saved reminder enabled state. */
const REMINDER_ENABLED_KEY = 'ashtanga30.reminderEnabled';

/** localStorage key for the last saved reminder time (HH:MM, 24-hour). */
const REMINDER_TIME_KEY = 'ashtanga30.reminderTime';

/** localStorage key for the last saved reminder days (comma-separated day numbers). */
const REMINDER_DAYS_KEY = 'ashtanga30.reminderDays';

/**
 * Default reminder time: 07:00 local time.
 */
export const REMINDER_DEFAULT_TIME = '07:00';

/**
 * Default reminder days: Monday through Saturday.
 * Day numbers: 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday.
 * Matches the issue contract where days=1,2,3,4,5,6 means Mon-Sat.
 */
export const REMINDER_DEFAULT_DAYS: readonly number[] = [1, 2, 3, 4, 5, 6];

/** Reminder settings as stored and passed around in the web app. */
export interface ReminderSettings {
  /** Whether reminders are enabled. */
  enabled: boolean;
  /** Time string in HH:MM 24-hour format, e.g. '07:00'. */
  time: string;
  /**
   * Day numbers: 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday,
   * 6=Saturday, 7=Sunday. NOT Java Calendar order.
   */
  days: number[];
}

/** Deep-link URI the native TWA wrapper intercepts (legacy, kept for reference). */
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
 * Open the native Android reminder settings screen (legacy deep link).
 *
 * Navigates to `ashtanga30-action://open-reminder-settings`, a custom
 * deep-link URI that the native TWA wrapper intercepts to launch the reminder
 * settings activity. In a plain browser or PWA the URI goes nowhere, which is
 * harmless. Never throws.
 *
 * The web app does NOT implement notifications, scheduling, or permission
 * prompts. All reminder logic lives in the native wrapper; this is only the
 * entry-point navigation.
 *
 * @deprecated Use the in-app reminder settings screen via onOpenReminder
 *   navigation instead. This function is kept for reference.
 */
export function openReminderSettings(): void {
  try {
    window.location.href = REMINDER_DEEP_LINK;
  } catch {
    /* navigation unavailable - ignore */
  }
}

/**
 * Load the last saved reminder settings from localStorage.
 *
 * Returns defaults (enabled=false, time='07:00', days=Mon-Sat) when nothing
 * is stored or storage is unavailable. The `enabled` default is false so the
 * first-time screen shows a clean off state that the user opts into.
 */
export function loadReminderSettings(): ReminderSettings {
  let enabled = false;
  let time = REMINDER_DEFAULT_TIME;
  let days = [...REMINDER_DEFAULT_DAYS];

  try {
    const rawEnabled = window.localStorage.getItem(REMINDER_ENABLED_KEY);
    if (rawEnabled !== null) {
      enabled = rawEnabled === '1';
    }
    const rawTime = window.localStorage.getItem(REMINDER_TIME_KEY);
    if (rawTime !== null && /^\d{2}:\d{2}$/.test(rawTime)) {
      time = rawTime;
    }
    const rawDays = window.localStorage.getItem(REMINDER_DAYS_KEY);
    if (rawDays !== null && rawDays.length > 0) {
      const parsed = rawDays
        .split(',')
        .map((s) => Number.parseInt(s, 10))
        .filter((n) => n >= 1 && n <= 7);
      if (parsed.length > 0) {
        days = parsed;
      }
    }
  } catch {
    /* storage unavailable - return defaults */
  }

  return { enabled, time, days };
}

/**
 * Persist reminder settings to localStorage.
 *
 * Silently no-ops if storage is unavailable. Called when the user saves
 * settings in the reminder screen, so their choices are restored on re-open.
 */
export function saveReminderSettingsLocally(settings: ReminderSettings): void {
  try {
    window.localStorage.setItem(
      REMINDER_ENABLED_KEY,
      settings.enabled ? '1' : '0',
    );
    window.localStorage.setItem(REMINDER_TIME_KEY, settings.time);
    window.localStorage.setItem(
      REMINDER_DAYS_KEY,
      settings.days.join(','),
    );
  } catch {
    /* storage unavailable - ignore */
  }
}

/**
 * Build the native deep-link URI for enabling a reminder with the given
 * time and days.
 *
 * Output format: `ashtanga30-action://save-reminder?enabled=1&time=HH%3AMM&days=N,N,...`
 *
 * The time is URL-encoded via encodeURIComponent so ':' becomes '%3A',
 * matching the issue contract (e.g. time=07%3A00).
 *
 * Days are a comma-separated list of day numbers (1=Monday ... 7=Sunday),
 * NOT URL-encoded (commas are safe in query values per the native contract).
 *
 * @param time  HH:MM 24-hour time string, e.g. '07:00'.
 * @param days  Array of day numbers (1-7, 1=Monday).
 */
export function buildReminderEnableUrl(time: string, days: number[]): string {
  return (
    `${REMINDER_SAVE_BASE}?enabled=1` +
    `&time=${encodeURIComponent(time)}` +
    `&days=${days.join(',')}`
  );
}

/**
 * Build the native deep-link URI for disabling reminders.
 *
 * Output: `ashtanga30-action://save-reminder?enabled=0`
 */
export function buildReminderDisableUrl(): string {
  return `${REMINDER_SAVE_BASE}?enabled=0`;
}

/**
 * Fire a custom-scheme deep-link URI without touching window.location.href.
 *
 * Uses a programmatically-clicked invisible anchor element so the TWA's
 * shouldOverrideUrlLoading intercepts the URI identically to a normal link
 * tap, but without triggering the browser's "page is navigating away"
 * scroll-reset lifecycle that causes a brief scrollbar flash when
 * window.location.href is assigned a custom scheme.
 *
 * Falls back gracefully (no throw) when the DOM is unavailable (e.g. in the
 * test environment) or when anchor creation/click fails for any reason.
 *
 * @internal
 */
function fireDeepLink(url: string): void {
  try {
    const a = document.createElement('a');
    a.href = url;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    /* DOM unavailable or navigation blocked - ignore */
  }
}

/**
 * Navigate to the native save-reminder deep link to enable a reminder.
 *
 * Persists the settings locally (for the reminder screen to restore on
 * re-open), then fires the enable deep link via an invisible anchor click so
 * the TWA wrapper intercepts it without causing a scroll-reset/scrollbar flash.
 * In a plain browser or PWA the URI goes nowhere, which is harmless.
 * Never throws.
 */
export function activateReminder(time: string, days: number[]): void {
  saveReminderSettingsLocally({ enabled: true, time, days });
  fireDeepLink(buildReminderEnableUrl(time, days));
}

/**
 * Navigate to the native save-reminder deep link to disable reminders.
 *
 * Persists the disabled state locally, then fires the disable deep link via
 * an invisible anchor click. Never throws.
 */
export function deactivateReminder(): void {
  try {
    const current = loadReminderSettings();
    saveReminderSettingsLocally({ ...current, enabled: false });
  } catch {
    /* ignore */
  }
  fireDeepLink(buildReminderDisableUrl());
}
