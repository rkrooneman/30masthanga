/**
 * ReminderSettingsScreen - Android-only in-app reminder configuration screen.
 *
 * Entry path: Home -> More -> Settings -> Practice reminder (Android context only).
 * Navigation pattern mirrors MantrasScreen and CatalogScreen: a full-screen
 * overlay with a back arrow that returns to home via history.back().
 *
 * === What this screen does ===
 * - Shows a reminder on/off toggle.
 * - Shows an approximate time picker (HTML time input), defaulting to 07:00.
 * - Shows weekday selection (Mon-Sat default), one toggle button per day.
 * - On save with enabled=true, opens the native deep-link URI that tells the
 *   Android TWA to schedule local notifications.
 * - On save with enabled=false, opens the native deep-link URI that tells the
 *   Android TWA to cancel scheduled notifications.
 * - Persists settings locally so they are restored on re-open.
 *
 * === What this screen does NOT do ===
 * - Does NOT request Web Notification permission.
 * - Does NOT schedule any notifications itself.
 * - Does NOT use the Web Notifications API.
 * - All notification logic lives in the native Android wrapper.
 *
 * === Deep-link contract ===
 * Enable:  ashtanga30-action://save-reminder?enabled=1&time=07%3A00&days=1,2,3,4,5,6
 * Disable: ashtanga30-action://save-reminder?enabled=0
 *
 * Weekday mapping (1=Monday ... 7=Sunday, matching the issue contract where
 * days=1,2,3,4,5,6 means Monday through Saturday).
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import { BackArrow } from '../components/icons/NavArrow';
import {
  loadReminderSettings,
  activateReminder,
  deactivateReminder,
  REMINDER_DEFAULT_TIME,
  REMINDER_DEFAULT_DAYS,
} from '../lib/androidBridge';

/** How long the confirmation message stays visible (ms). */
const CONFIRMATION_DURATION_MS = 3000;

/** Day descriptor: number (1=Mon ... 7=Sun) and short label. */
interface DayOption {
  day: number;
  label: string;
  fullLabel: string;
}

/**
 * Ordered weekday options. Day numbers: 1=Monday ... 7=Sunday, matching the
 * issue deep-link contract (days=1,2,3,4,5,6 = Mon-Sat).
 */
const DAY_OPTIONS: DayOption[] = [
  { day: 1, label: 'Mo', fullLabel: 'Monday' },
  { day: 2, label: 'Tu', fullLabel: 'Tuesday' },
  { day: 3, label: 'We', fullLabel: 'Wednesday' },
  { day: 4, label: 'Th', fullLabel: 'Thursday' },
  { day: 5, label: 'Fr', fullLabel: 'Friday' },
  { day: 6, label: 'Sa', fullLabel: 'Saturday' },
  { day: 7, label: 'Su', fullLabel: 'Sunday' },
];

/** Format an HH:MM time string for approximate display, e.g. '07:00' -> 'around 7:00'. */
function formatApproxTime(time: string): string {
  const [hStr, mStr] = time.split(':');
  const h = Number.parseInt(hStr ?? '7', 10);
  const m = Number.parseInt(mStr ?? '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return `around ${time}`;
  const hour = h % 12 === 0 ? 12 : h % 12;
  const ampm = h < 12 ? 'am' : 'pm';
  const mins = m === 0 ? '' : `:${String(m).padStart(2, '0')}`;
  return `around ${hour}${mins} ${ampm}`;
}

interface ReminderSettingsScreenProps {
  onBack: () => void;
}

function ReminderSettingsScreen({ onBack }: ReminderSettingsScreenProps) {
  // Load persisted settings once at mount. Each lazy initialiser runs exactly
  // once per mount (React guarantee), so calling loadReminderSettings() per
  // piece is the idiomatic approach and results in three fast localStorage reads.
  const [enabled, setEnabled] = useState<boolean>(() => {
    const s = loadReminderSettings();
    return s.enabled;
  });
  const [time, setTime] = useState<string>(() => {
    const s = loadReminderSettings();
    return s.time || REMINDER_DEFAULT_TIME;
  });
  const [selectedDays, setSelectedDays] = useState<Set<number>>(() => {
    const s = loadReminderSettings();
    const days = s.days.length > 0 ? s.days : [...REMINDER_DEFAULT_DAYS];
    return new Set(days);
  });

  /**
   * Confirmation message shown after save. Empty string means hidden.
   * Rendered into a reserved space below the save button so the layout
   * does not shift when it appears or disappears.
   */
  const [confirmation, setConfirmation] = useState<string>('');
  const confirmationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Show a confirmation message and auto-clear it after a short delay. */
  const showConfirmation = useCallback((message: string) => {
    // Cancel any in-flight auto-clear so rapid taps restart the timer.
    if (confirmationTimerRef.current !== null) {
      clearTimeout(confirmationTimerRef.current);
    }
    setConfirmation(message);
    confirmationTimerRef.current = setTimeout(() => {
      setConfirmation('');
      confirmationTimerRef.current = null;
    }, CONFIRMATION_DURATION_MS);
  }, []);

  // Clear any pending auto-clear timer when the component unmounts so the
  // callback never tries to call setConfirmation on an unmounted component.
  useEffect(() => {
    return () => {
      if (confirmationTimerRef.current !== null) {
        clearTimeout(confirmationTimerRef.current);
      }
    };
  }, []);

  const toggleDay = (day: number) => {
    setSelectedDays((prev) => {
      const next = new Set(prev);
      if (next.has(day)) {
        next.delete(day);
      } else {
        next.add(day);
      }
      return next;
    });
  };

  const handleSave = () => {
    if (enabled) {
      // Sort days in ascending order before passing to the bridge.
      const sortedDays = [...selectedDays].sort((a, b) => a - b);
      activateReminder(time, sortedDays);
      showConfirmation('Reminder saved.');
    } else {
      deactivateReminder();
      showConfirmation('Reminder turned off.');
    }
  };

  const sortedSelectedDays = [...selectedDays].sort((a, b) => a - b);

  return (
    <section className="screen overview reminder-screen">
      <header className="overview__header">
        <button
          type="button"
          className="button--icon button--icon-ghost overview__back"
          onClick={onBack}
          aria-label="Back to home"
        >
          <BackArrow className="overview__back-icon" />
        </button>
        <p className="overview__summary">Practice reminder</p>
      </header>

      <div className="reminder-screen__content">
        {/* On / Off toggle row */}
        <div className="reminder-screen__toggle-row">
          <label
            className="reminder-screen__toggle-label"
            htmlFor="reminder-enabled"
          >
            Remind me to practice
          </label>
          <button
            id="reminder-enabled"
            type="button"
            role="switch"
            aria-checked={enabled}
            className={`reminder-screen__switch${enabled ? ' reminder-screen__switch--on' : ''}`}
            onClick={() => setEnabled((v) => !v)}
          >
            <span className="reminder-screen__switch-thumb" />
          </button>
        </div>

        {/* Time and day settings, shown when enabled */}
        {enabled && (
          <>
            {/* Time picker */}
            <div className="reminder-screen__field">
              <div className="reminder-screen__field-header">
                <label
                  className="reminder-screen__field-label"
                  htmlFor="reminder-time"
                >
                  Time
                </label>
                <span className="reminder-screen__field-value">
                  {formatApproxTime(time)}
                </span>
              </div>
              <input
                id="reminder-time"
                type="time"
                className="reminder-screen__time-input"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>

            {/* Day selector */}
            <div className="reminder-screen__field">
              <div className="reminder-screen__field-header">
                <span className="reminder-screen__field-label">Days</span>
              </div>
              <div
                className="reminder-screen__days"
                role="group"
                aria-label="Reminder days"
              >
                {DAY_OPTIONS.map(({ day, label, fullLabel }) => (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={selectedDays.has(day)}
                    aria-label={fullLabel}
                    className={`reminder-screen__day-btn${selectedDays.has(day) ? ' reminder-screen__day-btn--active' : ''}`}
                    onClick={() => toggleDay(day)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Calm explanatory copy */}
        <p className="reminder-screen__note">
          Reminders are local notifications on your Android device. No data
          leaves your device and no account is needed.
        </p>

        {/* Save button */}
        <button
          type="button"
          className="button button--primary reminder-screen__save"
          disabled={enabled && selectedDays.size === 0}
          onClick={handleSave}
        >
          {enabled
            ? `Save${sortedSelectedDays.length > 0 ? '' : ''}`
            : 'Turn off reminder'}
        </button>

        {/*
          Confirmation feedback region. Space is always reserved (min-height)
          to avoid layout jitter when the message appears or disappears.
          aria-live="polite" with aria-atomic="true" announces the message to
          screen readers without interrupting ongoing speech.
        */}
        <p
          className="reminder-screen__confirmation"
          aria-live="polite"
          aria-atomic="true"
        >
          {confirmation}
        </p>
      </div>
    </section>
  );
}

export default ReminderSettingsScreen;
