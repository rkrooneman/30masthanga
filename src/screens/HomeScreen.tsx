/**
 * HomeScreen - the app's first screen.
 *
 * Keeps only the controls that shape the generated practice (breath pace and
 * Savasana) and the two primary actions: Generate and More.
 *
 * Everything that belongs in a secondary place (sound settings, pose catalog,
 * appearance, about) lives in the MoreSheet, opened via the More button.
 */

import { useMemo } from 'react';
import type { HomeScreenProps } from '../types/navigation';
import { poses } from '../data/poses';
import { generatePractice } from '../lib/generatePractice';
import {
  formatDuration,
  MIN_BREATH_SECONDS,
  MAX_BREATH_SECONDS,
  MIN_SAVASANA_MINUTES,
  MAX_SAVASANA_MINUTES,
  savasanaSecondsFromMinutes,
} from '../lib/timing';
import { mulberry32 } from '../lib/mulberry32';
import LotusMark from '../components/LotusMark';
import PracticeWeek from '../components/PracticeWeek';

/**
 * Fixed seed for the estimate only. The real "Generate" button uses genuine
 * randomness (Math.random, the generator's default) - this seed is purely so
 * the on-screen estimate is deterministic for a given breath pace and therefore
 * stable across slider drags.
 */
const ESTIMATE_SEED = 1;

function HomeScreen({
  breathSeconds,
  onBreathSecondsChange,
  savasanaMinutes,
  onSavasanaMinutesChange,
  onGenerate,
  onOpenMore,
}: HomeScreenProps) {
  // Stable estimate: recomputed only when the breath pace or the Savasana length
  // changes, and always with the SAME seeded rng, so a given pace + rest always
  // shows the same numbers.
  const estimate = useMemo(() => {
    const practice = generatePractice(poses, {
      breathSeconds,
      savasanaSeconds: savasanaSecondsFromMinutes(savasanaMinutes),
      rng: mulberry32(ESTIMATE_SEED),
    });
    return {
      duration: formatDuration(practice.totalSeconds),
      count: practice.poses.length,
    };
  }, [breathSeconds, savasanaMinutes]);

  const handleSliderChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onBreathSecondsChange(Number(event.target.value));
  };

  const handleSavasanaChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onSavasanaMinutesChange(Number(event.target.value));
  };

  return (
    <section className="home">
      <div className="home__brand">
        <LotusMark size={72} className="home__mark" />
        <h1 className="home__wordmark">ashtanga30</h1>
        <p className="home__tagline">a 30-minute Ashtanga companion</p>
        {/* Calm "last 7 days" petals - always shown, even with no history. Sits
            directly under the tagline, between the brand and the controls. */}
        <PracticeWeek />
      </div>

      <div className="home__controls">
        <div className="field">
          <div className="field__label-row">
            <label className="field__label" htmlFor="breath-pace">
              Breath pace
            </label>
            <span className="field__value">{breathSeconds}s per breath</span>
          </div>
          <input
            id="breath-pace"
            className="slider"
            type="range"
            min={MIN_BREATH_SECONDS}
            max={MAX_BREATH_SECONDS}
            step={1}
            value={breathSeconds}
            onChange={handleSliderChange}
          />
        </div>

        <div className="field">
          <div className="field__label-row">
            <label className="field__label" htmlFor="savasana-length">
              Savasana
            </label>
            <span className="field__value">{savasanaMinutes} min rest</span>
          </div>
          <input
            id="savasana-length"
            className="slider"
            type="range"
            min={MIN_SAVASANA_MINUTES}
            max={MAX_SAVASANA_MINUTES}
            step={1}
            value={savasanaMinutes}
            onChange={handleSavasanaChange}
          />
        </div>

        {/* The estimate is the RESULT of the practice choices above, so it sits
            last in the controls block, directly above the Generate button. */}
        <p className="home__estimate">
          <span className="home__estimate-label">Estimated practice</span>
          <span className="home__estimate-value">
            &asymp; {estimate.duration} &middot; {estimate.count} poses
          </span>
        </p>
      </div>

      <button
        type="button"
        className="button button--primary"
        onClick={() => onGenerate(breathSeconds)}
      >
        Generate my next practice
      </button>

      {/* More: calm secondary action, visually quieter than Generate. */}
      <button
        type="button"
        className="button button--ghost home__more-button"
        onClick={() => onOpenMore()}
      >
        More
      </button>
    </section>
  );
}

export default HomeScreen;
