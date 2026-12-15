/**
 * LockInfoDialog - a small, calm explainer dialog for safety-locked checkboxes
 * in the pose map (fixed-frame and counter-pose locks).
 *
 * Follows the same modal language as the About dialog and UnlockSheet:
 *   - .about-backdrop dim overlay (backdrop click closes)
 *   - role="dialog", aria-modal="true", aria-labelledby
 *   - Escape key closes
 *   - Single "Got it" close action
 *
 * Intentionally minimal: just a title, a short body, and a close button. No
 * new design system, no new motion - reuses .about-backdrop + .lock-info-dialog
 * surface card (styled near .leave-dialog / .unlock-sheet in index.css).
 */

import { useEffect, useRef } from 'react';

interface LockInfoDialogProps {
  /** Dialog heading. */
  title: string;
  /** Short explanatory body text. */
  message: string;
  /** Close the dialog (backdrop click, Escape, or "Got it"). */
  onClose: () => void;
}

function LockInfoDialog({ title, message, onClose }: LockInfoDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  // Close on Escape while open; move focus to the dialog card on mount so
  // keyboard users can reach the "Got it" button immediately.
  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="about-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="lock-info-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lock-info-heading"
        aria-describedby="lock-info-message"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="lock-info-heading" className="lock-info-dialog__heading">
          {title}
        </h2>
        <p id="lock-info-message" className="lock-info-dialog__message">
          {message}
        </p>
        <div className="lock-info-dialog__actions">
          <button
            type="button"
            className="button button--outline"
            onClick={onClose}
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

export default LockInfoDialog;
