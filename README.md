<img width="1200" height="630" alt="ashtanga30_og" src="https://github.com/user-attachments/assets/907303c3-0db0-4adf-b6c3-c8b78f9d96bd" />

# ashtanga30

A calm, mobile-first **30-minute Ashtanga companion** that generates a varied Primary Series practice and guides you through it, breath by breath, including the Sun Salutations move by move.

**Live app: [ashtanga30.com](https://ashtanga30.com/)** · **[Google Play](https://play.google.com/store/apps/details?id=com.ashtanga30.twa)**

The full Ashtanga Primary Series takes well over an hour, which makes a daily practice hard to sustain. ashtanga30 builds a fresh ~30-minute sequence each time (always faithful to Ashtanga's structure and order) so you get a complete, varied practice that fits into your day.

## Features

- **A fresh ~30-minute practice each time.** Generates a varied Primary Series sequence in canonical order: always the Sun Salutations (A ×3, B ×3), a proportional mix of standing, seated, and closing poses, and a shoulderstand and Savasana to close. No two sessions are identical.
- **Customize it, or take the whole series.** The Overview shows every pose in the series; check or uncheck any to tailor your practice, with a live running total that grows honestly past 30 minutes when you add more. The fixed frame (Sun Salutations, Shoulderstand, Savasana) stays locked. A "Full series" toggle selects everything at once, and "Foundation" narrows it to the essential root poses.
- **Vinyasas between seated poses.** A "Vinyasas" toggle on the Overview (on by default) weaves a breath-paced half-vinyasa (chaturanga, up dog, down dog, jump through) between consecutive seated poses. It is independent of "Foundation" and "Full series", and its time is budgeted into the 30-minute target, so generation picks slightly fewer seated poses to fit; turn it off, or add poses manually, for more asanas.
- **Guided Sun Salutations, move by move.** The salutations are modeled as their real vinyasa, one movement per breath phase (inhale or exhale), with Downward Dog entered on an exhale (the traditional breath) and held for five breaths. In place of the single pose icon, a live flow strip shows the salutation's positions as a fixed-center filmstrip: the current position sits centered and highlighted while the others slide past. Spoken cues carry you through hands-free, even in Down Dog: "last breath" ending the hold, "step forward" coming out, and "samasthiti" on the return to standing.
- **Guided practice.** A breathing circle paces every inhale and exhale at your chosen breath speed (a 4-7s slider), with calm transition countdowns between poses and traditional repeats (Navasana ×5, Setu Bandhasana ×3) counted in full. Multi-stage poses run each stage in turn (Utthita Hasta Padangusthasana moves through toe hold, leg to the side, head-to-knee, and hands-on-hips balance on each leg, with the same live flow strip marking the current position), and when Vinyasas are on a flow glyph and the current movement name lead you through each half-vinyasa. It finishes with a Namaste mark, a short summary (poses, breaths, duration), a soft bell, and a spoken "Namaste". The screen stays awake throughout.
- **Sound, your way.** Sound controls live in More > Settings > Sound. A Pose cues slider sets how each pose change is announced: Silent (nothing), Bell (a soft bell on every change), or Voice (the pose name is spoken, in place of the bell). A separate Breath cues toggle adds soft inhale/exhale tones, and an Ambient slider chooses a calm nature bed to practice to: Off, Forest, Rain, or Ocean (CC0 loops, played gaplessly via the Web Audio API and kept quiet under the cues). At the end, Voice closes with a bell and a spoken "Namaste", Bell closes with the bell alone, and Silent with neither. Every setting persists on-device, and the layers mix gracefully: breath tones blend with the ambient bed, and a voice or bell cue dips the ambient politely, then it returns. The Overview shows a compact sound summary with an Edit shortcut that opens Sound settings directly.
- **A gentle record of your week.** Home shows the last seven days as small leaves that fill in sage on the days you practice: a quiet, pressure-free nudge rather than a streak counter. Everything stays on-device.
- **Back where you expect.** The system Back gesture (and the browser Back button) steps back one screen, Guided to Overview to Home, rather than exiting. Backing out of a practice in progress asks for confirmation first.
- **Practice references in More.** The More sheet (accessible from Home) holds secondary references and settings in one calm place: Sound controls, Appearance (Light / Dark / System), and Practice references including the pose catalog and mantras. Website and Privacy links are also in More > About.
- **Mantras quick reference.** More > Practice references > Mantras opens a dedicated screen with the opening and closing Ashtanga mantras. A segmented switch selects Opening or Closing (defaults to Opening); one mantra is shown at a time, with transliteration and English meaning side by side. A clean quick reference with no article copy, no audio, and no effect on your practice or timing.
- **Made to keep.** Sanskrit-first pose names with English, drishti, tap-to-hear pronunciation, a read-only in-app pose catalog, original hand-drawn pose art, and an installable, offline-capable PWA.
- **Free to practice, one-time upgrade to steer.** The app is free, and every free user gets a complete, faithful, guided 30-minute practice: the auto-generated sequence from the full pose pool, vinyasas, all sound, and all Home settings. A single one-time in-app unlock ("Steer your practice") adds the ability to steer the sequence yourself: "Foundation" mode, "Full series" mode, and per-pose selection. The paywall gates control, never the practice. The unlock is purchased through Google Play Billing (via the Digital Goods API inside the TWA) and the entitlement is stored on-device, with a "Restore purchase" option for the same Google account. Outside a supporting browser the purchase is simply not offered and the app stays the complete free tier.

## Tech stack

- **React 19 + Vite 6 + TypeScript:** mobile-first, no backend.
- State-based navigation (no router), now integrated with browser history so the Back gesture and browser Back step back one screen. Practice generation and timing are pure, unit-tested TypeScript.
- Pose artwork is inline SVG (recolorable via `currentColor`); the pose icons are code-split and lazy-loaded so the Home screen loads light.
- PWA via `vite-plugin-pwa`; pose data and preferences stay on-device. Served with a `robots.txt` and `sitemap.xml` for search engines.

## Development

```sh
npm install    # install dependencies
npm run dev    # start the local dev server
npm run check  # run lint, build, validation, and all standalone tests
npm run build  # type-check and build for production
npm run lint   # lint
npm run icons  # regenerate the PWA PNG icons from the lotus SVG
```

Handy checks:

```sh
npx tsx src/data/validate-poses.ts            # validate the pose catalog
npx tsx src/lib/generatePractice.test.ts      # generation engine tests
npx tsx src/lib/guidedPlan.test.ts            # guided-practice plan tests
npx tsx src/components/poses/verify-coverage.ts  # confirm every pose has an icon
npx tsx src/lib/entitlement.test.ts           # entitlement persistence tests
npx tsx src/lib/billing.test.ts               # billing gate logic tests
npx tsx src/lib/reviewPrompt.test.ts          # in-app review eligibility tests
```

Visit `/?pilot` in dev to see the pose-icon contact sheet, `/?complete` to render the guided completion screen directly (Namaste mark + summary, including its bell and Namaste sounds) without playing through a whole practice, `/?seedweek` to seed a few days into the last-7-days practice log so the filled leaves can be previewed, or `/?unlock` and `/?lock` to preview the unlocked and gated (free) states without a real purchase. All of these hatches are DEV-only and stripped from production builds (the Digital Goods API only exists inside the TWA anyway, so the real purchase cannot run in a plain browser).

## Project structure

- `src/data/poses.ts`: the Ashtanga Primary Series catalog (58 poses): names, category, canonical order, breaths, sides, repeats, drishti, the `isBasic` flag for Foundation mode, and an optional multi-stage `flow` (the two Sun Salutations break into their move-by-move sub-poses and voice cues; Utthita Hasta Padangusthasana breaks into its four stages per leg).
- `src/lib/generatePractice.ts`: builds a valid, varied, under-30-minute sequence, weights the free budget across sections, protects a finishing pose, and supports Foundation mode.
- `src/lib/selectedPractice.ts`: builds the practice from the user-selected set of pose ids, in canonical order, with no 30-minute ceiling so a manual selection can exceed the target honestly.
- `src/lib/guidedPlan.ts` / `src/lib/timing.ts`: turn a practice into a breath-by-breath timeline, with the variable transition model; the salutation `flow` is expanded into sub-pose labels and per-breath voice cues, and when the Vinyasas toggle is on a half-vinyasa is inserted between consecutive seated poses (and budgeted into generation via `vinyasaSeconds`).
- `src/lib/voice.ts`: spoken pose-name playback (plus "switch sides", "Namaste", and the salutation cues "last breath" / "step/jump forward" / "samasthiti") for guided practice.
- `src/lib/guidance.ts`: the pure pose-cues model (Silent / Bell / Voice) and the independent breath-cues flag, including migration from the older sound preferences.
- `src/lib/breathCues.ts`: the soft inhale/exhale breath-tone player that blends with, and ducks alongside, the ambient sound.
- `src/lib/chime.ts`: the completion bell and the per-pose transition bell (both from `public/audio/effects/bell.mp3`), the latter used by the Bell and Voice pose-cue modes.
- `src/lib/audioBus.ts`: the duck bus that lets voice cues and the bell lower the ambient-sound volume while they play.
- `src/lib/ambient.ts`: the ambient-choice model (Off / Forest / Rain / Ocean), its slider-index and label helpers, the `/ambient/<name>.mp3` source paths, and migration from the older on/off preference.
- `src/lib/soundSummary.ts`: compact, human-readable summary of the active sound choices (Pose cue, Breath cues, Ambient), used by the MoreSheet's Settings > Sound row and the Overview's compact sound row.
- `src/components/MusicPanel.tsx`: the shell-level ambient player. It loops the chosen nature track gaplessly through the Web Audio API (an `AudioBufferSourceNode` with `loop = true` feeding a `GainNode`), which the native `<audio loop>` could not do without an audible seam. The gain node also carries the duck ramp and the corner mute/unmute button; `off` stops playback.
- `src/lib/audioContext.ts`: a single shared `AudioContext` for all Web Audio consumers (the bell and the ambient), created lazily so one user gesture unlocks both (and so iOS is not asked to juggle multiple contexts).
- `src/lib/ambientPref.ts`: the ambient-choice preference, a tiny pub/sub shared between the MoreSheet sound controls and the shell-level `MusicPanel`.
- `src/lib/navHistory.ts`: the pure reducer backing browser-history and Back-gesture navigation between Home, the read-only Catalog, the Mantras screen, Overview, and Guided.
- `src/lib/practiceLog.ts`: the on-device log of days a practice was completed, powering the last-7-days row on Home.
- `src/lib/entitlement.ts`: the on-device "steer" unlock entitlement (a tiny, try/catch-wrapped localStorage flag), decoupled from any billing code so the gating logic is unit-testable without Play.
- `src/lib/billing.ts`: the only Play-touching code. Wraps the Digital Goods API and a Play Billing `PaymentRequest` for the one-time `steer_unlock` product: `isBillingAvailable()`, `isProductAvailable()` (a `getDetails` precheck before launching the flow), `purchaseUnlock()`, and `restoreEntitlement()`. Every function is feature-detected and degrades gracefully (resolves false, never throws) outside a supporting TWA browser.
- `src/lib/reviewPrompt.ts`: the on-device in-app review prompt. After the user's 3rd distinct practised day, calls `window.requestReview` (injected by android-browser-helper inside the TWA) to trigger Google Play's native rating sheet. In unsupported browsers it no-ops without burning the one-time flag; in supported environments it is attempted at most once.
- `src/components/MoreSheet.tsx`: the secondary sheet accessible from Home's "More" action. Contains Settings (Sound controls, Practice reminder placeholder), Practice references (Pose catalog, Mantras), Appearance (Light / Dark / System), and About (including Website and Privacy links).
- `src/components/UnlockSheet.tsx`: the single calm unlock sheet, shown only when a free user taps a locked steer control. Shows the purchase (Unlock / Restore) when billing is available, or a gentle "needs Chrome" explanation when it is not (never a launch-time popup or a nag).
- `src/lib/entitlement.test.ts`, `src/lib/billing.test.ts`, `src/lib/reviewPrompt.test.ts`: dependency-free standalone test scripts (run via `npx tsx <file>`, no test framework) covering the on-device persistence, billing gate logic, and review eligibility respectively.
- `src/components/PracticeWeek.tsx` / `src/components/PetalMark.tsx`: the last-7-days leaf row and the single leaf marker (empty outline or filled sage).
- `public/audio/voice/`: prerecorded pose-name clips plus `namaste.mp3`, `switch_sides.mp3`, and the salutation cues `last_breath.mp3`, `step_jump_forward.mp3`, and `samasthiti.mp3`; `public/audio/effects/` holds `bell.mp3` (the completion bell) and the breath-cue tones `inhale.mp3` and `exhale.mp3`.
- `src/screens/`: Home, read-only Catalog, dedicated Mantras screen, Overview (editable map + carousel), and the Guided player.
- `src/screens/MantrasScreen.tsx`: the dedicated opening/closing mantra reference screen. Opening/Closing segmented switch, one mantra at a time, transliteration with English meaning. No audio, no article copy, no effect on practice or timing.
- `src/components/NamasteMark.tsx`: the completion Namaste mark (original traced SVG vector art).
- `src/components/FlowMark.tsx`: the abstract flow glyph shown in place of a pose icon during a half-vinyasa.
- `src/components/FlowStrip.tsx`: the live salutation/UHP flow strip shown in place of a pose icon, with the current position centered and highlighted.
- `src/components/icons/NavArrow.tsx`: the small centered chevron/back-arrow SVGs used by the navigation controls.
- `src/components/icons/LockGlyph.tsx`: the small padlock glyph shown on the gated steer controls (Foundation, Full series, per-pose selection) for a free user.
- `src/components/poses/`: the 68 pose icons and their registry.
- `src/components/poses/flowIcons.ts`: maps each salutation/UHP flow-position label to its icon.

## Notes

Drishti values follow standard Ashtanga (KPJAYI / David Swenson) convention and have been reviewed against it. They remain a study reference, not authoritative instruction. Pose icons are original schematic line drawings intended as clear references, not anatomical illustrations.

ashtanga30 ships as a Trusted Web Activity (TWA) on Google Play, so the installed Android app is the same site running full-screen. `public/.well-known/assetlinks.json`, served at `https://ashtanga30.com/.well-known/assetlinks.json`, holds the real SHA-256 signing-key fingerprints (the Play App Signing key, the upload key, and the testing-track keys) that verify domain ownership. With the file in place the app is domain-verified and launches full-screen with no browser chrome.

One TWA caveat worth knowing: Play Billing (the in-app unlock) works only when the TWA is backed by a browser that provides the Digital Goods API, which in practice means Chrome. A device whose default browser is a non-supporting one (for example Brave) will verify and run the TWA full-screen but cannot complete the purchase; `UnlockSheet` detects this and shows the calm "needs Chrome" explanation instead of a dead Unlock button. The free practice is unaffected.

## Disclaimer

ashtanga30 is provided for general informational and educational purposes only.
It is not medical advice and is not a substitute for guidance from a qualified
yoga instructor or healthcare professional. Yoga involves physical activity that
carries inherent risks. Consult your physician before beginning any exercise
programme, especially if you are pregnant, injured, or have a medical condition.
Always practise within your own limits and stop if you feel pain or discomfort.
The pose descriptions, drishti (gaze) references, and generated sequences are
schematic aids, not authoritative instruction. To the fullest extent permitted
by law, the author accepts no liability for any injury, loss, or damage arising
from use of this application. By using ashtanga30 you accept these terms.

## License

Licensed under the [MIT License](LICENSE). © 2026 Roderik Krooneman.

The bundled ambient sound consists of CC0 (public-domain) tracks; see
[CREDITS.md](CREDITS.md) for provenance. The pose illustrations are original
works created for this project.
