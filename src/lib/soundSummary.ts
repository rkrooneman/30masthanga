/**
 * soundSummary - compact, human-readable summary of the active sound choices.
 *
 * Used in the MoreSheet's Settings > Sound row value and in the Overview's
 * compact sound summary row. Extracted to its own module so it can be
 * imported in both the MoreSheet component and the App shell without
 * triggering a React fast-refresh warning.
 */

import type { PoseCue } from './guidance';
import type { AmbientChoice } from './ambient';
import { AMBIENT_LABELS } from './ambient';

/**
 * Compact, human-readable summary of the active sound choices.
 *
 * Order: pose cue, breath cues, ambient. Items only appear when active.
 * Falls back to 'Silent' when nothing is on.
 *
 * Example outputs:
 *   - 'Voice · Breath cues · Rain'
 *   - 'Bell'
 *   - 'Silent'
 */
export function soundSummaryText(
  poseCue: PoseCue,
  breathCuesOn: boolean,
  ambient: AmbientChoice,
): string {
  const parts: string[] = [];
  if (poseCue !== 'silent') {
    parts.push(poseCue === 'voice' ? 'Voice' : 'Bell');
  }
  if (breathCuesOn) parts.push('Breath cues');
  if (ambient !== 'off') parts.push(AMBIENT_LABELS[ambient]);
  return parts.length > 0 ? parts.join(' · ') : 'Silent';
}
