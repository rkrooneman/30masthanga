/**
 * App - the navigation shell + shared state for ashtanga30.
 *
 * SLICE 3 SCOPE: router-free navigation. There is no router library (a
 * deliberate design decision); instead this component holds a single `screen`
 * value plus the shared practice/breath state, passes handlers down, and renders
 * whichever screen is active. Later slices swap the Overview/Guided placeholders
 * for real screens without touching this wiring.
 *
 * === browser-history wiring (TWA/PWA back-gesture navigation) ===
 * The system/browser Back gesture steps guided -> overview -> home instead of
 * exiting the app, by mirroring each forward navigation into the real browser
 * History API. The model, deliberately kept simple and loop-free, is:
 *
 *   - FORWARD handlers PUSH a history entry. Going home->overview and
 *     overview->guided each call `window.history.pushState({ screen }, '')`.
 *     The initial 'home' screen is the base entry (never pushed).
 *   - ALL "go back" paths funnel through `window.history.back()` -- both the
 *     system/browser gesture AND the in-app back controls (Overview Back,
 *     Guided Exit). In-app buttons do NOT call setScreen directly; they pop
 *     history, which fires popstate, which is the single place that re-syncs
 *     React state. This keeps the history stack and the visible screen aligned,
 *     so one back gesture always steps exactly one screen.
 *   - A single mount-time `popstate` listener is the ONLY place that calls
 *     setScreen in response to navigation. It reads the target screen from
 *     `event.state.screen` (falling back to the navHistory reducer's screenBack
 *     from the current screen), so a back FROM home lands on the base 'home'
 *     entry and, one more back, lets the platform close the app / TWA activity
 *     (we never preventDefault or trap the user on home).
 *
 * Because pushes happen only in forward handlers and setScreen happens only in
 * the popstate handler, there is no double-push and no popstate loop: a
 * popstate-driven setScreen never pushes, and a forward push never triggers the
 * back path.
 *
 * SEAM FOR TASK 3: the confirm-before-leaving-a-running-practice dialog and
 * pause semantics are NOT built here. When they land, the guided back event is
 * the single interception point -- the popstate handler (or the Guided Exit
 * control that drives history.back()) is where a confirmation would gate the
 * overview transition. Task 2 leaves that seam clean without adding the dialog.
 */

import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import type { Screen } from './types/navigation';
import { useTheme } from './lib/useTheme';
import { poses } from './data/poses';
import { generatePractice } from './lib/generatePractice';
import {
  applyCounterPoseRule,
  COUNTER_POSE_ID,
  isCounterPoseLocked,
} from './lib/counterPose';
import { ROOT_SCREEN } from './lib/navHistory';
import { buildSelectedPractice } from './lib/selectedPractice';
import { seedFakePractice } from './lib/practiceLog';
import { requestAmbientPlay } from './lib/ambientPref';
import {
  loadBreathSeconds,
  saveBreathSeconds,
  loadSavasanaMinutes,
  saveSavasanaMinutes,
  loadBasicsOnly,
  saveBasicsOnly,
  loadFullSeriesEnabled,
  saveFullSeriesEnabled,
  loadVinyasasEnabled,
  saveVinyasasEnabled,
} from './lib/preferences';
import { savasanaSecondsFromMinutes } from './lib/timing';
import { loadEntitlement, saveEntitlement } from './lib/entitlement';
import { isBillingAvailable, restoreEntitlement } from './lib/billing';
import HomeScreen from './screens/HomeScreen';
import MusicPanel from './components/MusicPanel';
import MoreSheet, {
  type MoreSheetSection,
  type MoreSheetSource,
} from './components/MoreSheet';
import { loadPoseCue, loadBreathCuesOn } from './lib/preferences';
import { getAmbient } from './lib/ambientPref';
import { soundSummaryText } from './lib/soundSummary';

// OverviewScreen is heavy: it pulls in PoseMap -> PoseGraphic -> the pose-icon
// registry (59 icon SVGs) and FlowStrip -> flowIcons (more icon SVGs), roughly
// 350 KB of icon components. Home uses ZERO pose icons, so statically importing
// Overview here dragged that whole icon layer into the main chunk. Lazy-loading
// it (same pattern as GuidedScreen below) lets vite/rollup split the icons into
// their own chunk, so the initial Home load doesn't pay for them. It has a
// default export, which React.lazy requires.
const OverviewScreen = lazy(() => import('./screens/OverviewScreen'));

// CatalogScreen imports PoseGraphic and the ordered pose catalog, so keep it out
// of the Home bundle just like Overview. It is only opened from the quiet Home
// secondary action and does not need to load up front.
const CatalogScreen = lazy(() => import('./screens/CatalogScreen'));

// MantrasScreen is reference content only (no pose icons, no audio) but is still
// lazy-loaded for consistency with the other secondary screens and to keep the
// Home bundle lean.
const MantrasScreen = lazy(() => import('./screens/MantrasScreen'));

// ReminderSettingsScreen is Android-only (practice reminder configuration). It
// is lazy-loaded so it does not add to the main bundle for browser/PWA users
// who never see it. Only reachable in Android/TWA context.
const ReminderSettingsScreen = lazy(
  () => import('./screens/ReminderSettingsScreen'),
);

// GuidedScreen is heavy (buildGuidedPlan, BreathingCircle, PoseGraphic + its 58
// pose-icon SVGs, voice/chime, etc.) and is only needed once a practice starts
// (screen === 'guided', or the DEV-only `?complete` hatch). Lazy-loading it lets
// vite/rollup split it into its own chunk so Home/Overview don't pay for it up
// front. It has a default export, which React.lazy requires.
const GuidedScreen = lazy(() => import('./screens/GuidedScreen'));

// DEV-ONLY (pose-icon contact sheet): reached via the `?pilot` query string.
// Lazy-loaded (not a static top-level import) because PosePilot imports the pose
// registry (all 59 icon SVGs); a static import would pull that icon weight into
// the PRODUCTION main chunk even though the render is gated behind
// import.meta.env.DEV. As a lazy chunk it stays out of the prod main bundle
// while the DEV `?pilot` hatch still works. It has a default export.
const PosePilot = lazy(() => import('./components/poses/PosePilot'));

// DEV-ONLY seed guard: ensures the `?seedweek` hatch seeds the practice log at
// most once per page load (module scope survives re-renders, unlike a ref that
// would need a mounted component). Stripped from production with the DEV branch.
let seedWeekApplied = false;

// DEV-ONLY entitlement guard: ensures the `?unlock` / `?lock` hatches write the
// entitlement at most once per page load (same module-scope pattern as the seed
// guard above). Stripped from production with the DEV branch.
let unlockHatchApplied = false;

/**
 * DEV-ONLY entitlement escape hatch, resolved ONCE at state-init time: visiting
 * `/?unlock` sets the on-device entitlement (saveEntitlement(true)) and `/?lock`
 * clears it (saveEntitlement(false)), so BOTH the locked and unlocked UIs can be
 * previewed in a plain browser / Vercel preview WITHOUT Play. Returns the
 * entitlement to seed the `unlocked` state with: the hatched value when a hatch
 * is active, otherwise the stored entitlement. `import.meta.env.DEV` is
 * statically false in production, so the whole hatch branch (and its
 * saveEntitlement call) is stripped from the prod bundle, leaving just
 * loadEntitlement(). Runs the write at most once per page load via the
 * module-scope guard, mirroring the `?seedweek` hatch. Done in the state
 * initializer (not during render) so it never calls setState during render.
 */
function initialEntitlement(): boolean {
  if (import.meta.env.DEV && !unlockHatchApplied) {
    const search = window.location.search;
    // `?unlock` takes precedence; `?lock` (without `unlock`) clears. Checked in
    // this order because the substring 'lock' is contained in 'unlock'.
    if (search.includes('unlock') || search.includes('lock')) {
      unlockHatchApplied = true;
      const next = search.includes('unlock');
      saveEntitlement(next);
      return next;
    }
  }
  return loadEntitlement();
}

function App() {
  // Apply the user's appearance preference (light/dark/system) to <html
  // data-theme>. The hook also handles persistence. setTheme is passed to
  // MoreSheet so the appearance control can surface the control.
  const [theme, setTheme] = useTheme();
  // Keep TypeScript happy: theme is consumed via the data-theme attribute set
  // by the hook's effect; we do not render it directly here.
  void theme;

  // MoreSheet visibility, which section to open to, and where it was opened
  // from. 'menu' means the user came through the More/Settings menu (Back
  // chevron is shown when in a sub-view). 'overview' means the sheet was
  // opened directly to Sound from the pose overview (no Back chevron, Escape
  // closes the sheet rather than navigating to the menu).
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreSection, setMoreSection] = useState<MoreSheetSection>('menu');
  const [moreSource, setMoreSource] = useState<MoreSheetSource>('menu');

  const handleOpenMore = (
    section: MoreSheetSection = 'menu',
    source: MoreSheetSource = 'menu',
  ) => {
    setMoreSection(section);
    setMoreSource(source);
    setMoreOpen(true);
  };

  // Compact sound summary for the Overview row. Reading prefs directly (not via
  // local state) is intentional: App re-renders when moreOpen flips, so the
  // summary is always fresh when the sheet closes. No subscription needed.
  const soundSummary = soundSummaryText(
    loadPoseCue(),
    loadBreathCuesOn(),
    getAmbient(),
  );

  const [screen, setScreen] = useState<Screen>('home');
  // The practice is a user-editable SELECTION over the full catalog: a Set of
  // selected pose ids. The generator seeds it (its chosen poses = initially
  // checked); toggling a card adds/removes an id. `null` means "not generated
  // yet" (Home hasn't handed off a practice). The fixed frame (alwaysInclude)
  // is always present in the set and can never be unchecked. The DERIVED
  // practice (poses in canonical order + recomputed total) is memoised below.
  const [selectedIds, setSelectedIds] = useState<Set<string> | null>(null);
  // Breath pace is remembered across visits (persisted to localStorage).
  const [breathSeconds, setBreathSeconds] = useState<number>(loadBreathSeconds);
  // Closing-Savasana length in whole minutes (2..10), remembered across visits.
  // A sibling of the breath pace: it feeds BOTH the generator's ~30-min budget
  // (Savasana is inside the budget — Model A) and the guided closing rest.
  const [savasanaMinutes, setSavasanaMinutes] =
    useState<number>(loadSavasanaMinutes);
  // The chosen Savasana length in seconds, quantized-and-clamped in timing.ts.
  // Threaded into generation, the selected-practice total, and the guided plan so
  // all three agree on the same Savasana duration.
  const savasanaSeconds = savasanaSecondsFromMinutes(savasanaMinutes);
  // "Basics only" (Smart Start) mode, also remembered across visits.
  const [basicsOnly, setBasicsOnly] = useState<boolean>(loadBasicsOnly);
  // "Full series" mode (every catalog pose selected), remembered across visits.
  // Mutually exclusive with "Basics only" (enforced by the toggle handlers).
  const [fullSeries, setFullSeries] = useState<boolean>(loadFullSeriesEnabled);
  // "Vinyasas" mode (a half-vinyasa between consecutive seated poses), remembered
  // across visits, DEFAULT ON. Orthogonal to Basics/Full series - it can combine
  // with either. Threads into both generation (budget) and the guided plan.
  const [vinyasas, setVinyasas] = useState<boolean>(loadVinyasasEnabled);
  // Whether the one-time "steer" unlock has been purchased on this device. Gates
  // the Basics-only / Full-series toggles and the per-pose selection checkboxes
  // (the PAYWALL GATES CONTROL, not the practice - the auto-generated 30-min
  // practice and everything else stay free). Initialized from on-device
  // entitlement (entitlement.ts), with the DEV-only `?unlock` / `?lock` hatch
  // applied once at init (see initialEntitlement); a mount effect below also
  // attempts a silent Play restore so a reinstall / new device re-grants a prior
  // purchase.
  const [unlocked, setUnlocked] = useState<boolean>(initialEntitlement);
  // Whether Play Billing can actually run on this device. Only inside a TWA
  // whose Digital Goods service resolves (AND where PaymentRequest exists) can a
  // user complete the purchase; in a plain browser or a TWA backed by a
  // non-supporting browser (e.g. Brave / Firefox) the Digital Goods API is not
  // injected, so the unlock can never go through. `null` means "not yet
  // determined" (resolved within a tick of mount by the effect below). This is
  // threaded down to the UnlockSheet so, when billing is unavailable, the sheet
  // shows a calm "needs Chrome" explanation instead of a dead Unlock button. It
  // does NOT gate the locks themselves (see the gating note in OverviewScreen).
  const [billingAvailable, setBillingAvailable] = useState<boolean | null>(null);

  // The fixed frame - poses that must always be included and are NOT toggleable
  // (Sun Salutations A/B, Shoulderstand, Savasana). Derived once from the
  // catalog; used to seed selections and to guard the toggle handler.
  const fixedFrameIds = useMemo(
    () => new Set(poses.filter((p) => p.alwaysInclude).map((p) => p.id)),
    [],
  );

  // The DERIVED practice the Overview + Guided run consume: all catalog poses
  // whose id is in the selection, in canonical order, with a recomputed total
  // (no 30-min ceiling - a manual selection may exceed it, shown honestly).
  // Null until Home generates the first practice.
  const practice = useMemo(
    () =>
      selectedIds
        ? buildSelectedPractice(poses, selectedIds, breathSeconds, {
            vinyasas,
            savasanaSeconds,
          })
        : null,
    [selectedIds, breathSeconds, vinyasas, savasanaSeconds],
  );

  // Whether the closing counter-pose is currently rule-locked: true when a
  // backbend is in the selection, in which case the counter is forced in and its
  // checkbox must not be toggled off. Passed to the Overview so Task 4 can lock
  // the counter's checkbox in PoseMap.
  const counterPoseLocked = isCounterPoseLocked(selectedIds ?? new Set());

  // Browser-history <-> screen-state sync (see the module doc for the model).
  // A single mount-time popstate listener is the ONLY navigation-driven caller
  // of setScreen. Every FORWARD navigation pushes a history entry carrying its
  // target in `state.screen`; the ONLY entry without state is the base 'home'
  // entry (never pushed). So on ANY back event the target is simply
  // `event.state.screen`, or ROOT_SCREEN ('home') when we have landed back on
  // that stateless base entry -- this also correctly resolves a multi-step jump
  // (completion's history.go(-2) lands on the base entry -> home). Reading the
  // target from the recorded browser stack this way is exactly the navHistory
  // reducer's stack mode (resolveBack(current, stack)): the browser's entry list
  // IS the recorded Screen[] stack, so we defer to it rather than duplicating the
  // fixed BACK_OF chain here. Empty deps: subscribe once, never re-subscribe on
  // render. This handler never pushes, so it cannot loop.
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const target = (event.state as { screen?: Screen } | null)?.screen;
      setScreen(target ?? ROOT_SCREEN);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Once on mount, silently attempt a Play "restore": if the unlock product is
  // already owned on this Google account (e.g. after a reinstall or on a new
  // device), re-grant the entitlement and flip the UI to unlocked. Fully guarded
  // in billing.ts - outside the TWA (plain browser / PWA with no Digital Goods
  // API) restoreEntitlement resolves false and NEVER throws, so this is a quiet
  // no-op there. An `active` flag drops the result if the component unmounted
  // first. Empty deps: run exactly once.
  useEffect(() => {
    let active = true;
    restoreEntitlement()
      .then((owned) => {
        if (active && owned) setUnlocked(true);
      })
      .catch(() => {
        /* billing unavailable - stay locked, surface nothing */
      });
    // Also once on mount, feature-detect whether Play Billing can run here, so
    // the UnlockSheet can degrade gracefully when it cannot (showing a calm
    // "needs Chrome" explanation rather than a dead Unlock button). Fully
    // guarded in billing.ts - it resolves false and NEVER throws outside a
    // supporting TWA. Same `active` unmount guard as the restore above.
    isBillingAvailable()
      .then((available) => {
        if (active) setBillingAvailable(available);
      })
      .catch(() => {
        /* never throws; treat an unexpected error as "unavailable" */
        if (active) setBillingAvailable(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // DEV-ONLY pilot escape hatch: visiting `/?pilot` renders the pose-icon
  // contact sheet instead of the normal app. Computed after hooks (Rules of
  // Hooks). `import.meta.env.DEV` is statically false in production builds, so
  // this branch is stripped from the prod bundle. PosePilot is lazy-loaded, so
  // its render is wrapped in Suspense (quiet fallback while its chunk resolves).
  if (import.meta.env.DEV && window.location.search.includes('pilot')) {
    return (
      <Suspense fallback={null}>
        <PosePilot />
      </Suspense>
    );
  }

  // DEV-ONLY seed escape hatch: visiting `/?seedweek` seeds a few days into the
  // practice log (today, yesterday, 3/4/6 days ago) ONCE, then renders the normal
  // app so the filled petals in the Home "last 7 days" row can be previewed
  // without practicing for real. `import.meta.env.DEV` is statically false in
  // production, so this branch and the seedFakePractice import are stripped.
  if (
    import.meta.env.DEV &&
    !seedWeekApplied &&
    window.location.search.includes('seedweek')
  ) {
    seedWeekApplied = true;
    seedFakePractice([0, 1, 3, 4, 6]);
  }

  // DEV-ONLY completion escape hatch: visiting `/?complete` generates a practice
  // and mounts the Guided screen straight into its completion state (Namaste mark
  // + end-of-practice summary), so that screen can be iterated on without playing
  // through a whole practice. The completion bell + Namaste voice play (and
  // replay on refresh). Gated behind import.meta.env.DEV so it is stripped from
  // production builds.
  const devComplete =
    import.meta.env.DEV && window.location.search.includes('complete');
  // Generate the throwaway practice for the `?complete` hatch once (only when the
  // hatch is active). Not stateful - this render path never re-renders normally.
  const devPractice = devComplete
    ? generatePractice(poses, {
        breathSeconds,
        basicsOnly,
        vinyasas,
        savasanaSeconds,
      })
    : null;

  // Persist the breath pace whenever it changes (from the Home slider).
  const handleBreathSecondsChange = (pace: number) => {
    setBreathSeconds(pace);
    saveBreathSeconds(pace);
  };

  // Persist the Savasana length whenever it changes (from the Home slider).
  // Mirrors handleBreathSecondsChange: it updates the shared state (driving the
  // Home estimate) and persists on-device. The next Generate re-prices the
  // ~30-min budget with the new rest; the derived total re-computes via the memo.
  const handleSavasanaMinutesChange = (minutes: number) => {
    setSavasanaMinutes(minutes);
    saveSavasanaMinutes(minutes);
  };

  // Seed the selection from a freshly generated <=30-min practice: the
  // generator's chosen poses become the initially-checked set (the fixed frame
  // is included among them). Also clears "Full series" (persisted): a generated
  // set is capped at 30 min, so Full series can no longer be on.
  const seedFromGenerated = (pace: number, basics: boolean, vin: boolean) => {
    const generated = generatePractice(poses, {
      breathSeconds: pace,
      basicsOnly: basics,
      vinyasas: vin,
      // Savasana is inside the ~30-min budget, so the chosen rest length is part
      // of every generation. Read from the derived state (a longer rest → the
      // generator fits slightly less asana).
      savasanaSeconds,
    });
    // Normalize through the counter-pose rule (belt-and-suspenders): the
    // generator already includes the closing counter when a backbend is present
    // (Task 2), but running the same normalizer here keeps App the single source
    // of truth for the rule.
    setSelectedIds(applyCounterPoseRule(generated.poses.map((p) => p.id)));
    setFullSeries(false);
    saveFullSeriesEnabled(false);
  };

  // Generate a real (randomised) practice and advance to the overview.
  const handleGenerate = (pace: number) => {
    // This tap is a genuine user gesture - use it to start ambient sound if the
    // preference is enabled, since the initial autoplay on load was blocked and
    // this may be the user's first interaction. No-op when ambient is disabled.
    requestAmbientPlay();
    seedFromGenerated(pace, basicsOnly, vinyasas);
    setBreathSeconds(pace);
    saveBreathSeconds(pace);
    // FORWARD push (home->overview): add a real history entry so a later back
    // gesture pops us back to home. State stays in sync here directly; the
    // popstate handler only runs on BACK.
    window.history.pushState({ screen: 'overview' }, '');
    setScreen('overview');
  };

  const handleOpenCatalog = () => {
    window.history.pushState({ screen: 'catalog' }, '');
    setScreen('catalog');
  };

  const handleOpenMantras = () => {
    window.history.pushState({ screen: 'mantras' }, '');
    setScreen('mantras');
  };

  const handleOpenReminder = () => {
    window.history.pushState({ screen: 'reminder' }, '');
    setScreen('reminder');
  };

  // "New sequence": wipe the current selection and generate a fresh <=30-min set
  // at the same breath pace (re-seeding the selected set), turning Full series
  // off. Manual customisation is discarded - this is a clean regenerate.
  const handleRegenerate = () => {
    seedFromGenerated(breathSeconds, basicsOnly, vinyasas);
  };

  // Toggle a single pose in/out of the selection. Fixed-frame poses are never
  // toggleable (the checkbox is locked in the UI); guarded here defensively so a
  // stray call can never remove Savasana / Shoulderstand / the Salutations.
  const handleToggleSelected = (poseId: string) => {
    if (fixedFrameIds.has(poseId)) return;
    const base = selectedIds ?? new Set<string>();
    // Rule guard: while a backbend is selected the closing counter is locked in
    // and MUST NOT be toggled off (mirrors the fixed-frame early-return above).
    // The checkbox lock is Task 4's UI, but a stray toggle is refused here too.
    if (poseId === COUNTER_POSE_ID && isCounterPoseLocked(base)) return;
    const toggled = new Set(base);
    if (toggled.has(poseId)) toggled.delete(poseId);
    else toggled.add(poseId);
    // Normalize AFTER the user's add/remove so the counter's presence follows
    // the backbends: checking a backbend auto-adds the counter, and unchecking
    // the last backbend auto-removes it. Idempotent for non-backbend toggles.
    const next = applyCounterPoseRule(toggled);
    setSelectedIds(next);
    // Keep the "Full series" toggle honest: it is on exactly when every catalog
    // pose is selected. Unchecking any pose turns it off; checking the final
    // remaining pose turns it on. Recompute against the NORMALIZED set so the
    // auto-added/removed counter is reflected.
    const allSelected = poses.every((p) => next.has(p.id));
    if (allSelected !== fullSeries) {
      setFullSeries(allSelected);
      saveFullSeriesEnabled(allSelected);
    }
  };

  // Toggle "Basics only" mode: remember the choice and re-seed the selection
  // from a fresh generated set in the new mode, so the Overview reflects it
  // right away. Mutually exclusive with Full series - seedFromGenerated turns
  // Full series off. Uses `next` (not the async state) for the rebuild.
  const handleToggleBasics = (next: boolean) => {
    setBasicsOnly(next);
    saveBasicsOnly(next);
    seedFromGenerated(breathSeconds, next, vinyasas);
  };

  // Toggle "Full series" mode.
  //   ON  → select EVERY catalog pose (Basics off, both persisted). The user can
  //         still uncheck individual non-fixed poses on the Overview.
  //   OFF → regenerate a fresh <=30-min set (consistent with New sequence).
  // Persisted either way. Kept mutually exclusive with Basics.
  const handleToggleFullSeries = (next: boolean) => {
    setFullSeries(next);
    saveFullSeriesEnabled(next);
    if (next) {
      setBasicsOnly(false);
      saveBasicsOnly(false);
      // Every catalog pose includes both backbends, so the counter is already
      // in; normalize anyway to keep the rule applied consistently at every
      // selection write site (a no-op here).
      setSelectedIds(applyCounterPoseRule(poses.map((p) => p.id)));
    } else {
      // Regenerate a fresh <=30-min set. seedFromGenerated also clears Full
      // series (already false here) - harmless and keeps the invariant.
      seedFromGenerated(breathSeconds, basicsOnly, vinyasas);
    }
  };

  // Toggle "Vinyasas" mode: remember the choice and re-seed the selection from a
  // fresh generated set with the new flag, so the pose count reflects the new
  // budget immediately (a vinyasa practice budgets in the seated→seated
  // half-vinyasas, so it selects fewer seated poses). Orthogonal to Basics /
  // Full series - it does not touch either. Uses `next` (not the async state).
  // If Full series is currently on, seedFromGenerated turns it off (a generated
  // set is capped at 30 min), consistent with the Basics toggle.
  const handleToggleVinyasas = (next: boolean) => {
    setVinyasas(next);
    saveVinyasasEnabled(next);
    seedFromGenerated(breathSeconds, basicsOnly, next);
  };

  // Flip to the unlocked state after a successful purchase or restore (driven by
  // the UnlockSheet via OverviewScreen). billing.ts has already persisted the
  // entitlement on success; this only syncs the live UI state. Idempotent.
  const handleUnlock = () => setUnlocked(true);

  // In-app back controls funnel through history.back() rather than setScreen, so
  // the history stack and the visible screen stay aligned (the single popstate
  // handler does the actual setScreen). This is what makes one back gesture --
  // button OR system gesture -- always step exactly one screen, with no stale
  // forward entry left behind.
  const handleBackHome = () => window.history.back();
  const handleBackOverview = () => window.history.back();
  const handleStartGuided = () => {
    // Also a genuine gesture: ensure ambient is playing (if enabled) by the time
    // the guided run begins, in case the user reached here without an earlier tap
    // that started it.
    requestAmbientPlay();
    // FORWARD push (overview->guided): mirror the navigation into history so the
    // back gesture pops guided->overview. setScreen here (forward); popstate only
    // handles BACK.
    window.history.pushState({ screen: 'guided' }, '');
    setScreen('guided');
  };

  // Completion (guided->home "fresh start"). Unlike a single back step,
  // completion collapses BOTH forward entries (overview and guided) so the user
  // lands on the base 'home' entry with NO dangling forward entry -- one more
  // back gesture then exits the app rather than doing nothing or dropping the
  // user back into the just-finished practice.
  //
  // Task 5 history contract: while the completion (Namaste) screen is showing,
  // GuidedScreen keeps its single "guard" history entry ON TOP of the guided
  // entry (it is NOT torn down on completion). BOTH the completion screen's
  // "Return home" button AND a system back gesture funnel through the SAME path:
  // GuidedScreen does history.back() to pop that guard (App's popstate handler
  // resolves the landed entry's state.screen === 'guided', a no-op that keeps
  // GuidedScreen mounted so no completion audio replays and there is no flicker
  // to overview), then GuidedScreen's interceptor calls THIS handler. By then the
  // live stack is [home(base), overview, guided], so history.go(-2) jumps
  // straight to the base entry; that fires ONE popstate whose state is null (the
  // base entry is the one screen we never pushed state for), and the single
  // handler above resolves that to ROOT_SCREEN ('home'). No push happens, so
  // there is nothing stale ahead. Keeping the go(-2) here (rather than a bare
  // back()) is deliberate: the guard has already been popped by the time this
  // runs, so exactly the overview + guided entries remain above home to collapse.
  const handleComplete = () => window.history.go(-2);

  // DEV-ONLY: render the Guided completion screen directly for `/?complete`,
  // inside the normal app shell (so the MusicPanel + container styling apply).
  if (devComplete && devPractice) {
    return (
      <main className="app">
        <MusicPanel />
        <div className="app__container">
          {/*
            GuidedScreen is lazy-loaded (its own chunk). The Suspense fallback is
            a quiet, empty guided-player screen - matching the guided layout so
            there's no jarring flash of text while the chunk resolves (near-instant
            from the same origin on a warm cache). aria-busy announces the wait.
          */}
          <Suspense
            fallback={
              <section
                className="screen guided-player"
                aria-busy="true"
                aria-label="Loading practice"
              />
            }
          >
            <GuidedScreen
              practice={devPractice}
              breathSeconds={breathSeconds}
              vinyasas={vinyasas}
              savasanaSeconds={savasanaSeconds}
              // DEV-ONLY hatch: the app mounted straight into completion with NO
              // forward history entries, so the normal history-driven back paths
              // do not apply here. Preserve the prior behaviour (return to the
              // real Home screen) with a direct setScreen, rather than a
              // history.back()/go() that would background the app instead.
              onExit={() => setScreen('home')}
              onComplete={() => setScreen('home')}
              startComplete
            />
          </Suspense>
        </div>
      </main>
    );
  }

  return (
    <main className="app">
      {/*
        Rendered at the shell level, OUTSIDE the per-screen conditionals below,
        so the music panel is present on every screen and its <audio> element
        never unmounts on navigation - playback persists across Home → Overview
        → Guided. Collapsed by default; it only toggles a CSS class.
      */}
      <MusicPanel />

      <div className="app__container">
        {screen === 'home' && (
          <HomeScreen
            breathSeconds={breathSeconds}
            onBreathSecondsChange={handleBreathSecondsChange}
            savasanaMinutes={savasanaMinutes}
            onSavasanaMinutesChange={handleSavasanaMinutesChange}
            onGenerate={handleGenerate}
            onOpenMore={handleOpenMore}
          />
        )}

        {screen === 'catalog' && (
          <Suspense
            fallback={
              <section
                className="screen overview catalog"
                aria-busy="true"
                aria-label="Loading pose catalog"
              />
            }
          >
            <CatalogScreen
              breathSeconds={breathSeconds}
              onBackHome={handleBackHome}
            />
          </Suspense>
        )}

        {screen === 'mantras' && (
          <Suspense
            fallback={
              <section
                className="screen overview mantras-screen"
                aria-busy="true"
                aria-label="Loading mantras"
              />
            }
          >
            <MantrasScreen onBack={handleBackHome} />
          </Suspense>
        )}

        {screen === 'reminder' && (
          // ReminderSettingsScreen is Android-only: only reachable via the
          // MoreSheet in Android/TWA context. Lazy-loaded so it stays out of
          // the main bundle for browser/PWA users.
          <Suspense
            fallback={
              <section
                className="screen overview reminder-screen"
                aria-busy="true"
                aria-label="Loading reminder settings"
              />
            }
          >
            <ReminderSettingsScreen onBack={handleBackHome} />
          </Suspense>
        )}

        {screen === 'overview' && practice && selectedIds && (
          // OverviewScreen is lazy-loaded (its own chunk, carrying the pose-icon
          // layer); the Suspense fallback is a quiet, empty overview screen
          // matching the overview layout (no text flash) while its chunk
          // resolves. aria-busy announces the brief wait.
          <Suspense
            fallback={
              <section
                className="screen overview"
                aria-busy="true"
                aria-label="Loading overview"
              />
            }
          >
            <OverviewScreen
              practice={practice}
              breathSeconds={breathSeconds}
              savasanaSeconds={savasanaSeconds}
              selectedIds={selectedIds}
              onToggleSelected={handleToggleSelected}
              onBack={handleBackHome}
              onStartGuided={handleStartGuided}
              onRegenerate={handleRegenerate}
              basicsOnly={basicsOnly}
              onToggleBasics={handleToggleBasics}
              fullSeries={fullSeries}
              onToggleFullSeries={handleToggleFullSeries}
              vinyasas={vinyasas}
              onToggleVinyasas={handleToggleVinyasas}
              counterPoseLocked={counterPoseLocked}
              unlocked={unlocked}
              onUnlock={handleUnlock}
              billingAvailable={billingAvailable}
              onOpenSoundSettings={() => handleOpenMore('sound', 'overview')}
              soundSummary={soundSummary}
            />
          </Suspense>
        )}

        {screen === 'guided' && practice && (
          // GuidedScreen is lazy-loaded; the Suspense fallback is a quiet, empty
          // guided-player screen matching the guided layout (no text flash) while
          // its chunk resolves. aria-busy announces the brief wait.
          <Suspense
            fallback={
              <section
                className="screen guided-player"
                aria-busy="true"
                aria-label="Loading practice"
              />
            }
          >
            <GuidedScreen
              practice={practice}
              breathSeconds={breathSeconds}
              vinyasas={vinyasas}
              savasanaSeconds={savasanaSeconds}
              // Exit (mid-practice) is a single back: guided->overview, so it
              // funnels through history.back(). Complete is a full reset to the
              // base home entry (see handleComplete) so back after finishing
              // exits rather than re-entering the just-finished practice. On the
              // completion screen the "Return home" button and a system back
              // gesture BOTH reach here via the same path (GuidedScreen pops its
              // guard, then calls onComplete), so they land on home identically.
              onExit={handleBackOverview}
              onComplete={handleComplete}
            />
          </Suspense>
        )}
      </div>
      {/* MoreSheet is rendered at the shell level so it can be opened from both
          Home (via the More button) and Overview (via Sound summary Edit). It
          sits outside the app__container so its backdrop covers the full viewport.
          It is a no-op (renders null) when closed. */}
      <MoreSheet
        open={moreOpen}
        section={moreSection}
        source={moreSource}
        onClose={() => setMoreOpen(false)}
        onOpenCatalog={handleOpenCatalog}
        onOpenMantras={handleOpenMantras}
        onOpenReminder={handleOpenReminder}
        theme={theme}
        onThemeChange={setTheme}
      />
      <Analytics />
      <SpeedInsights />
    </main>
  );
}

export default App;
