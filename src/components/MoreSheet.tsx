/**
 * MoreSheet - a secondary sheet accessible from the Home screen's "More" button.
 *
 * Contains sections that belong in a calm secondary place rather than on the
 * primary Home screen:
 *   - Settings (Sound controls, Practice reminder placeholder)
 *   - Practice references (Pose Catalog link, Mantras link)
 *   - Appearance (Light / Dark / System)
 *   - About ashtanga30
 *
 * The sheet can be opened directly to its Sound sub-view via the `section`
 * prop, so the Overview's compact Sound summary "Edit" action lands the user
 * straight in the sound settings.
 *
 * Sound state is managed here (read from prefs on mount, persisted on change)
 * so this is the single place sound controls live. The ambient slider MUST call
 * setAmbient() synchronously inside its onChange to keep the audio gesture chain
 * unbroken (browsers block audio started outside a user gesture).
 *
 * Mantras are reference content and live on their own dedicated screen. Tapping
 * the Mantras row closes this sheet and navigates there via onOpenMantras.
 */

import { useEffect, useState } from 'react';
import type { ThemePreference } from '../lib/useTheme';
import {
  loadPoseCue,
  savePoseCue,
  loadBreathCuesOn,
  saveBreathCuesOn,
} from '../lib/preferences';
import {
  type PoseCue,
  poseCueToIndex,
  indexToPoseCue,
} from '../lib/guidance';
import { getAmbient, setAmbient } from '../lib/ambientPref';
import {
  type AmbientChoice,
  AMBIENT_LABELS,
  ambientToIndex,
  indexToAmbient,
} from '../lib/ambient';
import { soundSummaryText } from '../lib/soundSummary';
import { isAndroidContext } from '../lib/androidBridge';

/** Which top-level section is showing in the sheet. */
type MoreSection = 'menu' | 'sound' | 'about';

/**
 * Which section to open the sheet to. When omitted the top-level menu is shown.
 * Callers that need to jump straight to sound settings pass 'sound'.
 */
export type MoreSheetSection = 'menu' | 'sound';

/**
 * Where the sheet was opened from. 'menu' means the user tapped More/Settings
 * and there is a menu to go back to. 'overview' means the sheet was opened
 * directly to Sound from the pose overview and there is no menu to return to,
 * so the Back chevron is hidden and Escape closes the sheet instead.
 */
export type MoreSheetSource = 'menu' | 'overview';

interface MoreSheetProps {
  open: boolean;
  /** Which section to show on open. Defaults to 'menu'. */
  section?: MoreSheetSection;
  /**
   * Where the sheet was opened from. Controls Back chevron visibility and
   * Escape behaviour when viewing a sub-section directly (without a menu
   * to return to). Defaults to 'menu'.
   */
  source?: MoreSheetSource;
  onClose: () => void;
  /** Open the pose catalog screen (navigates away). */
  onOpenCatalog: () => void;
  /** Open the mantras screen (closes sheet and navigates away). */
  onOpenMantras: () => void;
  /**
   * Open the in-app reminder settings screen (Android context only).
   * Closes the sheet and navigates to the reminder screen.
   */
  onOpenReminder: () => void;
  /** Current appearance preference (light/dark/system). */
  theme: ThemePreference;
  /** Update the appearance preference. Persisted by the useTheme hook. */
  onThemeChange: (next: ThemePreference) => void;
}

/**
 * Human-readable name for each pose cue. Mirrors POSE_CUE_ORDER in guidance.ts.
 */
const POSE_CUE_LABELS: Record<PoseCue, string> = {
  silent: 'Silent',
  bell: 'Bell',
  voice: 'Voice',
};

function MoreSheet({
  open,
  section: initialSection = 'menu',
  source = 'menu',
  onClose,
  onOpenCatalog,
  onOpenMantras,
  onOpenReminder,
  theme,
  onThemeChange,
}: MoreSheetProps) {
  // Which sub-view is currently showing inside the sheet.
  const [view, setView] = useState<MoreSection>(initialSection);

  // Detect Android TWA context once (never changes during session).
  const [isAndroid] = useState<boolean>(isAndroidContext);

  // Sound state: managed here, the single source of truth for sound controls.
  const [poseCue, setPoseCue] = useState<PoseCue>(loadPoseCue);
  const [breathCuesOn, setBreathCuesOn] = useState<boolean>(loadBreathCuesOn);
  const [ambient, setAmbientState] = useState<AmbientChoice>(getAmbient);

  // When the sheet is opened or the requested section changes, reset to that view.
  useEffect(() => {
    if (open) {
      setView(initialSection);
    }
  }, [open, initialSection]);

  // Close on Escape while the sheet is open.
  // When opened directly from the overview (source === 'overview'), there is no
  // menu layer to fall back to, so Escape always closes rather than navigating
  // to a menu that was never shown. When opened from the More menu (source ===
  // 'menu'), Escape steps back to the menu first, then closes on the next press.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (view !== 'menu' && source === 'menu') {
          setView('menu');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, view, source, onClose]);

  const handlePoseCueChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = indexToPoseCue(Number(e.target.value));
    setPoseCue(next);
    savePoseCue(next);
  };

  const handleBreathCuesSliderChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const next = Number(e.target.value) === 1;
    setBreathCuesOn(next);
    saveBreathCuesOn(next);
  };

  // Synchronous on purpose: setAmbient() must run inside the input event so
  // MusicPanel's play() fires within the user gesture. Do NOT debounce or defer.
  const handleAmbientChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = indexToAmbient(Number(e.target.value));
    setAmbientState(next);
    setAmbient(next);
  };

  if (!open) return null;

  return (
    <div
      className="about-backdrop"
      onClick={onClose}
    >
      <div
        className="about more-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={view === 'sound' ? 'Sound settings' : 'More'}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: back arrow when in a sub-view that has a menu to return to;
            hidden when the sheet was opened directly from the overview because
            there is no menu layer behind the current view. Close is always shown. */}
        <div className="more-sheet__header">
          {view !== 'menu' && source === 'menu' && (
            <button
              type="button"
              className="button--icon button--icon-ghost more-sheet__back"
              aria-label="Back"
              onClick={() => setView('menu')}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="more-sheet__back-icon"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          )}
          <span className="more-sheet__title">
            {view === 'menu' && 'More'}
            {view === 'sound' && 'Sound'}
            {view === 'about' && 'About'}
          </span>
          <button
            type="button"
            className="button--icon button--icon-ghost about__close more-sheet__close"
            aria-label="Close"
            onClick={onClose}
          >
            &times;
          </button>
        </div>

        <div className="more-sheet__body">
          {/* Top-level menu */}
          {view === 'menu' && (
            <>
              {/* Settings section */}
              <section className="more-sheet__section">
                <h3 className="more-sheet__section-title">Settings</h3>
                <ul className="more-sheet__list">
                  <li>
                    <button
                      type="button"
                      className="more-sheet__row"
                      onClick={() => setView('sound')}
                    >
                      <span className="more-sheet__row-label">Sound</span>
                      <span className="more-sheet__row-value">
                        {soundSummaryText(poseCue, breathCuesOn, ambient)}
                      </span>
                      <svg
                        className="more-sheet__row-chevron"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </button>
                  </li>
                  <li>
                    {isAndroid ? (
                      <button
                        type="button"
                        className="more-sheet__row"
                        onClick={() => {
                          onClose();
                          onOpenReminder();
                        }}
                      >
                        <span className="more-sheet__row-label">
                          Practice reminder
                        </span>
                        <svg
                          className="more-sheet__row-chevron"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1.6}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </button>
                    ) : (
                      <div
                        className="more-sheet__row more-sheet__row--disabled"
                        aria-disabled="true"
                      >
                        <span className="more-sheet__row-label">
                          Practice reminder
                        </span>
                        <span className="more-sheet__row-note">
                          Available in the Android app
                        </span>
                      </div>
                    )}
                  </li>
                </ul>
              </section>

              {/* Practice references section */}
              <section className="more-sheet__section">
                <h3 className="more-sheet__section-title">
                  Practice references
                </h3>
                <ul className="more-sheet__list">
                  <li>
                    <button
                      type="button"
                      className="more-sheet__row"
                      onClick={() => {
                        onClose();
                        onOpenCatalog();
                      }}
                    >
                      <span className="more-sheet__row-label">Pose catalog</span>
                      <svg
                        className="more-sheet__row-chevron"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="more-sheet__row"
                      onClick={() => {
                        onClose();
                        onOpenMantras();
                      }}
                    >
                      <span className="more-sheet__row-label">Mantras</span>
                      <svg
                        className="more-sheet__row-chevron"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </button>
                  </li>
                </ul>
              </section>

              {/* Appearance section */}
              <section className="more-sheet__section">
                <h3 className="more-sheet__section-title">Appearance</h3>
                <div className="more-sheet__appearance-wrap">
                  <div
                    className="appearance-control"
                    role="group"
                    aria-labelledby="more-appearance-label"
                  >
                    <span
                      id="more-appearance-label"
                      className="appearance-control__label"
                    >
                      Theme
                    </span>
                    <div className="appearance-control__group">
                      {(
                        [
                          { value: 'light', label: 'Light' },
                          { value: 'system', label: 'System' },
                          { value: 'dark', label: 'Dark' },
                        ] as { value: ThemePreference; label: string }[]
                      ).map(({ value, label }) => (
                        <label key={value} className="appearance-control__option">
                          <input
                            type="radio"
                            name="more-appearance"
                            className="appearance-control__radio"
                            value={value}
                            checked={theme === value}
                            onChange={() => onThemeChange(value)}
                          />
                          <span className="appearance-control__seg">
                            {label}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              {/* About section */}
              <section className="more-sheet__section">
                <h3 className="more-sheet__section-title">About</h3>
                <ul className="more-sheet__list">
                  <li>
                    <button
                      type="button"
                      className="more-sheet__row"
                      onClick={() => setView('about')}
                    >
                      <span className="more-sheet__row-label">About ashtanga30</span>
                      <svg
                        className="more-sheet__row-chevron"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </button>
                  </li>
                  <li>
                    <a
                      className="more-sheet__row"
                      href="https://ashtanga30.com"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="more-sheet__row-label">Website</span>
                      <svg
                        className="more-sheet__row-chevron"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </a>
                  </li>
                  <li>
                    <a
                      className="more-sheet__row"
                      href="https://ashtanga30.com/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="more-sheet__row-label">Privacy</span>
                      <svg
                        className="more-sheet__row-chevron"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </a>
                  </li>
                  <li>
                    <a
                      className="more-sheet__row"
                      href="https://play.google.com/store/apps/details?id=com.ashtanga30.twa"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="more-sheet__row-label">
                        Rate Ashtanga30
                      </span>
                      <svg
                        className="more-sheet__row-chevron"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </a>
                  </li>
                </ul>
              </section>
            </>
          )}

          {/* Sound settings sub-view */}
          {view === 'sound' && (
            <div className="more-sheet__sound-view">
              <div className="field home__pose-cues">
                <div className="field__label-row">
                  <label className="field__label" htmlFor="ms-pose-cues">
                    Pose cues
                  </label>
                  <span className="field__value">
                    {POSE_CUE_LABELS[poseCue]}
                  </span>
                </div>
                <input
                  id="ms-pose-cues"
                  className="slider"
                  type="range"
                  min={0}
                  max={2}
                  step={1}
                  value={poseCueToIndex(poseCue)}
                  onChange={handlePoseCueChange}
                  aria-valuetext={POSE_CUE_LABELS[poseCue]}
                />
                <div className="home__pose-cues-stops" aria-hidden="true">
                  <span>Silent</span>
                  <span>Bell</span>
                  <span>Voice</span>
                </div>
              </div>

              <div className="field home__breath-cues">
                <div className="field__label-row">
                  <label className="field__label" htmlFor="ms-breath-cues">
                    Breath cues
                  </label>
                  <span className="field__value">
                    {breathCuesOn ? 'On' : 'Off'}
                  </span>
                </div>
                <input
                  id="ms-breath-cues"
                  className="slider"
                  type="range"
                  min={0}
                  max={1}
                  step={1}
                  value={breathCuesOn ? 1 : 0}
                  onChange={handleBreathCuesSliderChange}
                  aria-valuetext={breathCuesOn ? 'On' : 'Off'}
                />
                <div className="home__breath-cues-stops" aria-hidden="true">
                  <span>Off</span>
                  <span>On</span>
                </div>
              </div>

              <div className="field home__ambient">
                <div className="field__label-row">
                  <label className="field__label" htmlFor="ms-ambient">
                    Ambient
                  </label>
                  <span className="field__value">{AMBIENT_LABELS[ambient]}</span>
                </div>
                <input
                  id="ms-ambient"
                  className="slider"
                  type="range"
                  min={0}
                  max={3}
                  step={1}
                  value={ambientToIndex(ambient)}
                  onChange={handleAmbientChange}
                  aria-valuetext={AMBIENT_LABELS[ambient]}
                />
                <div className="home__ambient-stops" aria-hidden="true">
                  <span>Off</span>
                  <span>Forest</span>
                  <span>Rain</span>
                  <span>Ocean</span>
                </div>
              </div>
            </div>
          )}

          {/* About sub-view */}
          {view === 'about' && (
            <div className="more-sheet__about-view">
              <p className="about__text">
                ashtanga30 generates a varied ~30-minute Ashtanga Primary Series
                practice that always opens with the sun salutations and closes
                with a shoulderstand and rest, keeping the traditional order,
                a shorter practice you can sustain daily.
              </p>

              <p className="about__text about__text--muted">
                No account, no ads. Your preferences and practice history stay
                on your device.{' '}
                <a
                  className="about__link"
                  href="https://ashtanga30.com/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Privacy policy
                </a>
              </p>

              <p className="about__text about__text--muted">
                ashtanga30 is for general informational purposes only and is not
                medical advice or a substitute for a qualified instructor. Yoga
                involves physical activity with inherent risks, so consult
                your physician before starting, practise within your limits, and
                stop if you feel pain. The author accepts no liability for injury
                or loss arising from use of this app.
              </p>

              <p className="about__text about__text--muted">
                Background ambient sound: CC0 public-domain tracks (see the
                project's CREDITS). Pose illustrations are original works.
                Open-source under the MIT License.
              </p>

              <p className="about__text about__text--muted">
                <a
                  className="about__link"
                  href="https://github.com/rkrooneman/30masthanga"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View the project on GitHub
                </a>
              </p>

              <p className="about__copyright">&copy; 2026 Roderik Krooneman</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default MoreSheet;
