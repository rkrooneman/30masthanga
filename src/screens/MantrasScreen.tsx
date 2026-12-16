/**
 * MantrasScreen - a dedicated reference screen for the opening and closing
 * Ashtanga mantras.
 *
 * Entry path: Home -> More -> Practice references -> Mantras.
 * Navigation pattern mirrors CatalogScreen: a full-screen overlay with a back
 * arrow that returns to home via history.back().
 *
 * Design decisions:
 * - Opening/Closing segmented switch, default Opening.
 * - Only one mantra shown at a time.
 * - Transliteration is larger than translation (reference-reading focus).
 * - Standalone om lines carry no translation underneath.
 * - No explanatory copy, no audio, no practice or timing changes.
 */

import { useState } from 'react';
import { BackArrow } from '../components/icons/NavArrow';

/** Which mantra is active. */
type MantraChoice = 'opening' | 'closing';

/** A single line in a mantra: the transliteration and optional English meaning. */
interface MantraLine {
  transliteration: string;
  meaning?: string;
}

const OPENING_MANTRA: MantraLine[] = [
  { transliteration: 'ōṃ' },
  { transliteration: '' },
  {
    transliteration: 'vande gurūṇāṁ caraṇāravinde',
    meaning: 'I bow to the lotus feet of Gurus',
  },
  {
    transliteration: 'sandarśita svātma sukhāvabodhe',
    meaning: "The awakening happiness of one's own Self-revealed,",
  },
  {
    transliteration: 'niḥśreyase jāṅgalikāyamāne',
    meaning: 'Beyond better, acting like the Jungle physician,',
  },
  {
    transliteration: 'saṁsāra hālāhala mohaśāntyai',
    meaning: 'Pacifying delusion, the poison of Samsara.',
  },
  { transliteration: '' },
  {
    transliteration: 'ābāhu puruṣākāraṁ',
    meaning: 'Taking the form of a man to the shoulders,',
  },
  {
    transliteration: 'śaṅkhacakrāsi dhāriṇam',
    meaning: 'Holding a conch, a discus, and a sword,',
  },
  {
    transliteration: 'sahasra śirasaṁ śvetaṁ',
    meaning: 'One thousand heads white,',
  },
  {
    transliteration: 'praṇamāmi patañjalim',
    meaning: 'To Patanjali, I salute.',
  },
  { transliteration: '' },
  { transliteration: 'ōṃ' },
];

const CLOSING_MANTRA: MantraLine[] = [
  { transliteration: 'ōṃ' },
  { transliteration: '' },
  {
    transliteration: 'svasti prajābhyaḥ',
    meaning: 'May all be well with mankind.',
  },
  {
    transliteration: 'paripālayantāṁ nyāyena mārgeṇa mahīṁ mahīśāḥ',
    meaning:
      'May the leaders of the earth protect in every way by keeping to the right path.',
  },
  {
    transliteration: 'gobrāmaṇebhyaḥ śubhamastu nityaṁ',
    meaning:
      'May there be goodness for all those who know the earth to be sacred.',
  },
  {
    transliteration: 'lokāḥ samastāḥ sukhino bhavantu',
    meaning: 'May all the worlds be happy.',
  },
  { transliteration: '' },
  {
    transliteration: 'ōṃ śāntiḥ śāntiḥ śāntiḥ',
    meaning: 'Om peace, peace, peace.',
  },
];

interface MantrasScreenProps {
  onBack: () => void;
}

function MantrasScreen({ onBack }: MantrasScreenProps) {
  const [mantraChoice, setMantraChoice] = useState<MantraChoice>('opening');

  const lines = mantraChoice === 'opening' ? OPENING_MANTRA : CLOSING_MANTRA;

  return (
    <section className="screen overview mantras-screen">
      <header className="overview__header">
        <button
          type="button"
          className="button--icon button--icon-ghost overview__back"
          onClick={onBack}
          aria-label="Back to home"
        >
          <BackArrow className="overview__back-icon" />
        </button>
        <p className="overview__summary">Mantras</p>
      </header>

      <div className="mantras-screen__content">
        {/* Opening / Closing segmented control */}
        <div
          className="mantra-switcher"
          role="group"
          aria-label="Mantra selection"
        >
          <div className="mantra-switcher__group">
            {(
              [
                { value: 'opening', label: 'Opening' },
                { value: 'closing', label: 'Closing' },
              ] as { value: MantraChoice; label: string }[]
            ).map(({ value, label }) => (
              <label key={value} className="mantra-switcher__option">
                <input
                  type="radio"
                  name="mantra-choice"
                  className="mantra-switcher__radio"
                  value={value}
                  checked={mantraChoice === value}
                  onChange={() => setMantraChoice(value)}
                />
                <span className="mantra-switcher__seg">{label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Mantra lines */}
        <div className="mantra-lines" aria-live="polite" aria-atomic="true">
          {lines.map((line, i) => {
            if (!line.transliteration) {
              return (
                <div
                  key={i}
                  className="mantra-lines__spacer"
                  aria-hidden="true"
                />
              );
            }
            return (
              <div key={i} className="mantra-lines__pair">
                <span className="mantra-lines__transliteration">
                  {line.transliteration}
                </span>
                {line.meaning && (
                  <span className="mantra-lines__meaning">{line.meaning}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default MantrasScreen;
