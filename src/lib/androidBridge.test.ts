/**
 * Deterministic, dependency-free test for the androidBridge module.
 *
 * Run with:  npx tsx src/lib/androidBridge.test.ts
 *
 * No test framework, no deps. androidBridge reads/writes `window.localStorage`
 * and reads `window.location.search`, so this file installs a minimal in-memory
 * localStorage shim and a swappable `window` (assigned to both globalThis and
 * globalThis.window) BEFORE importing the module. A separate throwing shim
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

// androidBridge reads `window.localStorage`, `window.location.search`, and
// `window.openReminderSettings`, so expose all on a global `window`. The
// `window` object is MUTATED in place below so the already-imported module
// keeps reading the live references.
const g = globalThis as unknown as {
  localStorage: MemoryStorage | ThrowingStorage;
  window: {
    localStorage: MemoryStorage | ThrowingStorage;
    location: { search: string };
    openReminderSettings?: () => void;
  };
};
g.localStorage = memory;
g.window = { localStorage: memory, location: { search: '' } };

const { isAndroidContext, markAndroidContext, openReminderSettings } =
  await import('./androidBridge');

// --- minimal assertion helper -------------------------------------------------
let assertionCount = 0;
const failures: string[] = [];

function check(condition: boolean, message: string): void {
  assertionCount++;
  if (!condition) {
    failures.push(message);
  }
}

/** Reset to a clean in-memory store, no query param, no bridge function. */
function reset(): void {
  memory.clear();
  g.window = { localStorage: memory, location: { search: '' } };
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
  g.window.location = { search: '?android=1' };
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
  g.window.location = { search: '?android=0' };
  check(
    isAndroidContext() === false,
    'query param 0: ?android=0 must not trigger Android context',
  );
  g.window.location = { search: '?android=true' };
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
  g.window.location = { search: '' };
  check(
    isAndroidContext() === true,
    'persisted flag: isAndroidContext must return true when flag is stored (no query param)',
  );
}

// ---------------------------------------------------------------------------
// 6. openReminderSettings: does nothing when window.openReminderSettings is
//    absent (plain browser / no bridge injected).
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
    'no bridge: openReminderSettings must not throw when function is absent',
  );
}

// ---------------------------------------------------------------------------
// 7. openReminderSettings: calls window.openReminderSettings() when present.
// ---------------------------------------------------------------------------
{
  reset();
  let callCount = 0;
  g.window.openReminderSettings = () => {
    callCount++;
  };
  openReminderSettings();
  check(
    callCount === 1,
    'bridge present: openReminderSettings must call window.openReminderSettings once',
  );
}

// ---------------------------------------------------------------------------
// 8. openReminderSettings: does not propagate when the bridge function throws.
// ---------------------------------------------------------------------------
{
  reset();
  g.window.openReminderSettings = () => {
    throw new Error('bridge error');
  };
  let threw = false;
  try {
    openReminderSettings();
  } catch {
    threw = true;
  }
  check(
    threw === false,
    'throwing bridge: openReminderSettings must not throw when bridge throws',
  );
}

// ---------------------------------------------------------------------------
// 9. Graceful on storage failure: isAndroidContext returns false without query
//    param, markAndroidContext does not throw, openReminderSettings does not throw.
// ---------------------------------------------------------------------------
{
  reset();
  g.window.localStorage = new ThrowingStorage();
  g.window.location = { search: '' };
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
  g.window.location = { search: '?android=1' };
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

// --- report -------------------------------------------------------------------
if (failures.length > 0) {
  console.error(`\n=== ANDROID BRIDGE TESTS FAILED (${failures.length}) ===`);
  for (const f of failures) console.error(`  \u2717 ${f}`);
  console.error(`\n(${assertionCount} assertions run)`);
  process.exit(1);
}

console.log('ALL ANDROID BRIDGE TESTS PASSED');
console.log(`${assertionCount} assertions run.`);
