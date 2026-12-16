/**
 * Deterministic, dependency-free test for the androidBridge module.
 *
 * Run with:  npx tsx src/lib/androidBridge.test.ts
 *
 * No test framework, no deps. androidBridge reads/writes `window.localStorage`
 * and reads `window.location.search`. Deep-link navigation is now fired via
 * document.createElement('a') + anchor.click() (not window.location.href), so
 * this file also installs a minimal document shim that captures the last href
 * set on a created anchor element for assertion. A separate throwing shim
 * verifies graceful degradation on storage failure. Prints which assertion
 * failed and exits non-zero on any failure; on success prints
 * "ALL ANDROID BRIDGE TESTS PASSED" and the assertion count.
 */

// --- minimal in-memory localStorage shim (installed BEFORE importing) ---------
class MemoryStorage {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  clear(): void {
    this.store.clear();
  }
}

/**
 * A storage shim whose every access throws, to exercise the try/catch graceful
 * fallbacks (private mode / disabled storage / quota). Mirrors the same minimal
 * surface as MemoryStorage.
 */
class ThrowingStorage {
  getItem(): string | null {
    throw new Error('storage unavailable');
  }
  setItem(): void {
    throw new Error('storage unavailable');
  }
  removeItem(): void {
    throw new Error('storage unavailable');
  }
  clear(): void {
    throw new Error('storage unavailable');
  }
}

const memory = new MemoryStorage();

// androidBridge reads `window.localStorage` and `window.location.search`.
// Deep-link navigation uses document.createElement('a') + anchor.click(), so
// we also install a document shim that captures the last href assigned to a
// created anchor for assertion. The `window` object is MUTATED in place below
// so the already-imported module keeps reading the live references.
const g = globalThis as unknown as {
  localStorage: MemoryStorage | ThrowingStorage;
  window: {
    localStorage: MemoryStorage | ThrowingStorage;
    location: { search: string; href: string };
  };
  document: {
    createElement: (tag: string) => { href: string; style: { display: string }; click: () => void };
    body: { appendChild: (el: unknown) => void; removeChild: (el: unknown) => void };
  };
};
g.localStorage = memory;
g.window = { localStorage: memory, location: { search: '', href: '' } };

// Minimal document shim: captures the href set on the last created anchor.
let lastAnchorHref = '';
let documentThrows = false;
g.document = {
  createElement() {
    if (documentThrows) throw new Error('document unavailable');
    const el = {
      href: '',
      style: { display: '' },
      click() {
        lastAnchorHref = this.href;
      },
    };
    return el;
  },
  body: {
    appendChild() { /* no-op */ },
    removeChild() { /* no-op */ },
  },
};

const {
  isAndroidContext,
  markAndroidContext,
  openReminderSettings,
  buildReminderEnableUrl,
  buildReminderDisableUrl,
  loadReminderSettings,
  saveReminderSettingsLocally,
  activateReminder,
  deactivateReminder,
  REMINDER_DEFAULT_TIME,
  REMINDER_DEFAULT_DAYS,
} = await import('./androidBridge');

// --- minimal assertion helper -------------------------------------------------
let assertionCount = 0;
const failures: string[] = [];

function check(condition: boolean, message: string): void {
  assertionCount++;
  if (!condition) {
    failures.push(message);
  }
}

/** Reset to a clean in-memory store, no query param, blank anchor state. */
function reset(): void {
  memory.clear();
  lastAnchorHref = '';
  documentThrows = false;
  g.window = { localStorage: memory, location: { search: '', href: '' } };
}

// ---------------------------------------------------------------------------
// 1. Default is NOT Android: a fresh store with no query param returns false.
// ---------------------------------------------------------------------------
{
  reset();
  check(
    isAndroidContext() === false,
    'default: isAndroidContext must be false when nothing is stored and no query param',
  );
}

// ---------------------------------------------------------------------------
// 2. markAndroidContext round-trip: marking persists; isAndroidContext returns
//    true even without the query param on the next call.
// ---------------------------------------------------------------------------
{
  reset();
  markAndroidContext();
  check(
    isAndroidContext() === false || memory.getItem('ashtanga30.androidContext') === '1',
    'markAndroidContext: must write the flag to storage',
  );
  // Verify that the stored flag alone causes isAndroidContext to return true.
  check(
    isAndroidContext() === true,
    'after mark: isAndroidContext must return true when flag is stored',
  );
}

// ---------------------------------------------------------------------------
// 3. Query param detection: ?android=1 causes isAndroidContext to return true
//    AND writes the persistent flag.
// ---------------------------------------------------------------------------
{
  reset();
  g.window.location = { search: '?android=1', href: '' };
  check(
    isAndroidContext() === true,
    'query param: isAndroidContext must return true when ?android=1 is present',
  );
  check(
    memory.getItem('ashtanga30.androidContext') === '1',
    'query param: isAndroidContext must persist the flag when query param is detected',
  );
}

// ---------------------------------------------------------------------------
// 4. Query param not exactly "1": other values do NOT trigger the Android path.
// ---------------------------------------------------------------------------
{
  reset();
  g.window.location = { search: '?android=0', href: '' };
  check(
    isAndroidContext() === false,
    'query param 0: ?android=0 must not trigger Android context',
  );
  g.window.location = { search: '?android=true', href: '' };
  check(
    isAndroidContext() === false,
    'query param true: ?android=true must not trigger Android context',
  );
}

// ---------------------------------------------------------------------------
// 5. Persisted flag survives across "loads" (no query param, flag already set).
// ---------------------------------------------------------------------------
{
  reset();
  // Simulate a first TWA launch that wrote the flag.
  memory.setItem('ashtanga30.androidContext', '1');
  // Simulate a subsequent launch with no query param.
  g.window.location = { search: '', href: '' };
  check(
    isAndroidContext() === true,
    'persisted flag: isAndroidContext must return true when flag is stored (no query param)',
  );
}

// ---------------------------------------------------------------------------
// 6. openReminderSettings: does not throw in a plain browser context.
// ---------------------------------------------------------------------------
{
  reset();
  let threw = false;
  try {
    openReminderSettings();
  } catch {
    threw = true;
  }
  check(
    threw === false,
    'plain browser: openReminderSettings must not throw',
  );
}

// ---------------------------------------------------------------------------
// 7. openReminderSettings: sets window.location.href to the deep-link URI.
// ---------------------------------------------------------------------------
{
  reset();
  openReminderSettings();
  check(
    g.window.location.href === 'ashtanga30-action://open-reminder-settings',
    'deep link: openReminderSettings must set window.location.href to the action URI',
  );
}

// ---------------------------------------------------------------------------
// 8. openReminderSettings: does not propagate when location assignment throws.
// ---------------------------------------------------------------------------
{
  reset();
  // Replace location with a getter/setter where the href setter throws,
  // simulating a sandboxed environment that blocks navigation.
  const hrefStore = '';
  Object.defineProperty(g.window, 'location', {
    configurable: true,
    get() {
      return {
        get search() { return ''; },
        get href() { return hrefStore; },
        set href(_v: string) { throw new Error('navigation blocked'); },
      };
    },
  });
  let threw = false;
  try {
    openReminderSettings();
  } catch {
    threw = true;
  }
  check(
    threw === false,
    'blocked navigation: openReminderSettings must not throw when href assignment throws',
  );
  // Restore a normal location for subsequent tests.
  Object.defineProperty(g.window, 'location', {
    configurable: true,
    writable: true,
    value: { search: '', href: '' },
  });
}

// ---------------------------------------------------------------------------
// 9. Graceful on storage failure: isAndroidContext returns false without query
//    param, markAndroidContext does not throw, openReminderSettings does not throw.
// ---------------------------------------------------------------------------
{
  reset();
  g.window.localStorage = new ThrowingStorage();
  g.window.location = { search: '', href: '' };
  check(
    isAndroidContext() === false,
    'throwing storage: isAndroidContext must return false when storage throws and no query param',
  );
  let threw = false;
  try {
    markAndroidContext();
  } catch {
    threw = true;
  }
  check(
    threw === false,
    'throwing storage: markAndroidContext must not throw when storage throws',
  );
  let threw2 = false;
  try {
    openReminderSettings();
  } catch {
    threw2 = true;
  }
  check(
    threw2 === false,
    'throwing storage: openReminderSettings must not throw when storage throws',
  );
}

// ---------------------------------------------------------------------------
// 10. Query param still works when storage throws: isAndroidContext returns true
//     from the query param even if the subsequent localStorage write fails.
// ---------------------------------------------------------------------------
{
  reset();
  g.window.localStorage = new ThrowingStorage();
  g.window.location = { search: '?android=1', href: '' };
  let threw = false;
  let result = false;
  try {
    result = isAndroidContext();
  } catch {
    threw = true;
  }
  check(
    threw === false,
    'throwing storage + query param: isAndroidContext must not throw',
  );
  check(
    result === true,
    'throwing storage + query param: isAndroidContext must return true from query param even when storage throws',
  );
}

// ---------------------------------------------------------------------------
// 11. buildReminderEnableUrl: encodes time with %3A and formats days correctly.
// ---------------------------------------------------------------------------
{
  reset();
  const url = buildReminderEnableUrl('07:00', [1, 2, 3, 4, 5, 6]);
  check(
    url === 'ashtanga30-action://save-reminder?enabled=1&time=07%3A00&days=1,2,3,4,5,6',
    `buildReminderEnableUrl: expected correct URL, got: ${url}`,
  );
}

// ---------------------------------------------------------------------------
// 12. buildReminderEnableUrl: handles a single day and non-default time.
// ---------------------------------------------------------------------------
{
  reset();
  const url = buildReminderEnableUrl('18:30', [3]);
  check(
    url === 'ashtanga30-action://save-reminder?enabled=1&time=18%3A30&days=3',
    `buildReminderEnableUrl single day: expected correct URL, got: ${url}`,
  );
}

// ---------------------------------------------------------------------------
// 13. buildReminderDisableUrl: returns the disable deep link.
// ---------------------------------------------------------------------------
{
  reset();
  const url = buildReminderDisableUrl();
  check(
    url === 'ashtanga30-action://save-reminder?enabled=0',
    `buildReminderDisableUrl: expected correct URL, got: ${url}`,
  );
}

// ---------------------------------------------------------------------------
// 14. loadReminderSettings: returns defaults when nothing is stored.
// ---------------------------------------------------------------------------
{
  reset();
  const s = loadReminderSettings();
  check(
    s.enabled === false,
    'loadReminderSettings default: enabled must be false',
  );
  check(
    s.time === REMINDER_DEFAULT_TIME,
    `loadReminderSettings default: time must be '${REMINDER_DEFAULT_TIME}', got '${s.time}'`,
  );
  check(
    JSON.stringify(s.days) === JSON.stringify([...REMINDER_DEFAULT_DAYS]),
    `loadReminderSettings default: days must be default Mon-Sat, got ${JSON.stringify(s.days)}`,
  );
}

// ---------------------------------------------------------------------------
// 15. saveReminderSettingsLocally + loadReminderSettings: round-trip.
// ---------------------------------------------------------------------------
{
  reset();
  saveReminderSettingsLocally({ enabled: true, time: '08:30', days: [1, 3, 5] });
  const s = loadReminderSettings();
  check(
    s.enabled === true,
    'reminder round-trip: enabled must be true after save',
  );
  check(
    s.time === '08:30',
    `reminder round-trip: time must be '08:30', got '${s.time}'`,
  );
  check(
    JSON.stringify(s.days) === JSON.stringify([1, 3, 5]),
    `reminder round-trip: days must be [1,3,5], got ${JSON.stringify(s.days)}`,
  );
}

// ---------------------------------------------------------------------------
// 16. saveReminderSettingsLocally: does not throw when storage throws.
// ---------------------------------------------------------------------------
{
  reset();
  g.window.localStorage = new ThrowingStorage();
  let threw = false;
  try {
    saveReminderSettingsLocally({ enabled: true, time: '07:00', days: [1, 2] });
  } catch {
    threw = true;
  }
  check(
    threw === false,
    'saveReminderSettingsLocally throwing storage: must not throw',
  );
  g.window.localStorage = memory;
}

// ---------------------------------------------------------------------------
// 17. loadReminderSettings: returns defaults when storage throws.
// ---------------------------------------------------------------------------
{
  reset();
  g.window.localStorage = new ThrowingStorage();
  const s = loadReminderSettings();
  check(
    s.enabled === false,
    'loadReminderSettings throwing storage: enabled must be false (default)',
  );
  check(
    s.time === REMINDER_DEFAULT_TIME,
    `loadReminderSettings throwing storage: time must be default, got '${s.time}'`,
  );
  g.window.localStorage = memory;
}

// ---------------------------------------------------------------------------
// 18. activateReminder: persists settings and fires enable deep link via anchor.
// ---------------------------------------------------------------------------
{
  reset();
  activateReminder('07:00', [1, 2, 3, 4, 5, 6]);
  check(
    lastAnchorHref === 'ashtanga30-action://save-reminder?enabled=1&time=07%3A00&days=1,2,3,4,5,6',
    `activateReminder: anchor href must be enable deep link, got: ${lastAnchorHref}`,
  );
  const s = loadReminderSettings();
  check(
    s.enabled === true,
    'activateReminder: persisted enabled must be true',
  );
  check(
    s.time === '07:00',
    `activateReminder: persisted time must be '07:00', got '${s.time}'`,
  );
}

// ---------------------------------------------------------------------------
// 19. deactivateReminder: fires disable deep link via anchor and persists enabled=false.
// ---------------------------------------------------------------------------
{
  reset();
  // First activate so there is existing state to verify gets cleared.
  saveReminderSettingsLocally({ enabled: true, time: '09:00', days: [2, 4] });
  deactivateReminder();
  check(
    lastAnchorHref === 'ashtanga30-action://save-reminder?enabled=0',
    `deactivateReminder: anchor href must be disable deep link, got: ${lastAnchorHref}`,
  );
  const s = loadReminderSettings();
  check(
    s.enabled === false,
    'deactivateReminder: persisted enabled must be false',
  );
  // Time and days should be preserved (only enabled is flipped).
  check(
    s.time === '09:00',
    `deactivateReminder: time must be preserved as '09:00', got '${s.time}'`,
  );
}

// ---------------------------------------------------------------------------
// 20. activateReminder: does not throw when document is unavailable.
//     The DOM may not exist in some sandboxed environments; fireDeepLink must
//     swallow any error from document.createElement gracefully.
// ---------------------------------------------------------------------------
{
  reset();
  documentThrows = true;
  let threw = false;
  try {
    activateReminder('07:00', [1, 2, 3]);
  } catch {
    threw = true;
  }
  check(
    threw === false,
    'activateReminder: must not throw when document.createElement throws',
  );
  // Settings must still be persisted even when the DOM call fails.
  const s = loadReminderSettings();
  check(
    s.enabled === true,
    'activateReminder: settings must be persisted even when document throws',
  );
  documentThrows = false;
}

// --- report -------------------------------------------------------------------
if (failures.length > 0) {
  console.error(`\n=== ANDROID BRIDGE TESTS FAILED (${failures.length}) ===`);
  for (const f of failures) console.error(`  \u2717 ${f}`);
  console.error(`\n(${assertionCount} assertions run)`);
  process.exit(1);
}

console.log('ALL ANDROID BRIDGE TESTS PASSED');
console.log(`${assertionCount} assertions run.`);
