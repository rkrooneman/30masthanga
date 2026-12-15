/**
 * Deterministic, dependency-free test for the theme preference functions in
 * preferences.ts (loadThemePreference / saveThemePreference).
 *
 * Run with:  npx tsx src/lib/preferences.test.ts
 *
 * No test framework, no deps. Installs a minimal in-memory localStorage shim
 * (assigned to globalThis.window.localStorage) BEFORE importing the module,
 * matching the same pattern used in entitlement.test.ts. Prints which
 * assertion failed and exits non-zero on any failure; on success prints
 * "ALL PREFERENCES TESTS PASSED" and the assertion count.
 */

// --- minimal in-memory localStorage shim (installed BEFORE importing) --------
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
const g = globalThis as unknown as {
  localStorage: MemoryStorage | ThrowingStorage;
  window: { localStorage: MemoryStorage | ThrowingStorage };
};
g.localStorage = memory;
g.window = { localStorage: memory };

const { loadThemePreference, saveThemePreference } = await import(
  './preferences'
);

// --- minimal assertion helper -------------------------------------------------
let assertionCount = 0;
const failures: string[] = [];

function check(condition: boolean, message: string): void {
  assertionCount++;
  if (!condition) {
    failures.push(message);
  }
}

/** Reset to a clean in-memory store between blocks. */
function reset(): void {
  memory.clear();
  g.window.localStorage = memory;
}

// ---------------------------------------------------------------------------
// 1. Default is 'system': a fresh store (nothing saved) returns 'system'.
// ---------------------------------------------------------------------------
{
  reset();
  check(
    loadThemePreference() === 'system',
    `default: loadThemePreference must return 'system' when nothing is stored`,
  );
}

// ---------------------------------------------------------------------------
// 2. Valid round-trips: each of the three valid values saves and loads back.
// ---------------------------------------------------------------------------
{
  reset();
  saveThemePreference('light');
  check(
    loadThemePreference() === 'light',
    `round-trip: after saveThemePreference('light'), load must return 'light'`,
  );
}

{
  reset();
  saveThemePreference('dark');
  check(
    loadThemePreference() === 'dark',
    `round-trip: after saveThemePreference('dark'), load must return 'dark'`,
  );
}

{
  reset();
  saveThemePreference('system');
  check(
    loadThemePreference() === 'system',
    `round-trip: after saveThemePreference('system'), load must return 'system'`,
  );
}

// ---------------------------------------------------------------------------
// 3. Invalid stored value returns 'system'.
// ---------------------------------------------------------------------------
{
  reset();
  memory.setItem('ashtanga30.theme', 'auto');
  check(
    loadThemePreference() === 'system',
    `invalid: stored 'auto' must return default 'system'`,
  );
  memory.setItem('ashtanga30.theme', '');
  check(
    loadThemePreference() === 'system',
    `invalid: stored empty string must return default 'system'`,
  );
  memory.setItem('ashtanga30.theme', 'Dark');
  check(
    loadThemePreference() === 'system',
    `invalid: stored 'Dark' (wrong case) must return default 'system'`,
  );
}

// ---------------------------------------------------------------------------
// 4. Missing key (explicitly removed) returns 'system'.
// ---------------------------------------------------------------------------
{
  reset();
  saveThemePreference('dark');
  memory.removeItem('ashtanga30.theme');
  check(
    loadThemePreference() === 'system',
    `missing: after removeItem, loadThemePreference must return 'system'`,
  );
}

// ---------------------------------------------------------------------------
// 5. Graceful on storage failure: load returns 'system', save is a no-op.
// ---------------------------------------------------------------------------
{
  reset();
  g.window.localStorage = new ThrowingStorage();
  check(
    loadThemePreference() === 'system',
    `throwing: loadThemePreference must return 'system' when storage throws`,
  );
  let threw = false;
  try {
    saveThemePreference('dark');
  } catch {
    threw = true;
  }
  check(
    threw === false,
    `throwing: saveThemePreference must not throw when storage throws`,
  );
}

// --- report -------------------------------------------------------------------
if (failures.length > 0) {
  console.error(`\n=== PREFERENCES TESTS FAILED (${failures.length}) ===`);
  for (const f of failures) console.error(`  \u2717 ${f}`);
  console.error(`\n(${assertionCount} assertions run)`);
  process.exit(1);
}

console.log('ALL PREFERENCES TESTS PASSED');
console.log(`${assertionCount} assertions run.`);
