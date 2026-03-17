/**
 * Stateful LLM response cache for integration test record/replay.
 * TypeScript port of llm_lib/cache.py
 *
 * Responses are cached as ordered "tapes" per (test_name, function_name),
 * stored in a SQLite database. Controlled via environment variables:
 *
 *   LLM_CACHE_MODE = capture | replay | (unset)
 *   LLM_CACHE_DB   = path to SQLite file (default: .llm_cache.db)
 */

import Database from 'better-sqlite3';

// ---------------------------------------------------------------------------
// Test name management (module-level variable, no ContextVar needed in Node)
// ---------------------------------------------------------------------------

let _testName: string | null = null;

export function setTestName(name: string): void {
  _testName = name;
}

export function getTestName(): string | null {
  return _testName ?? process.env.LLM_CACHE_TEST_NAME ?? null;
}

// ---------------------------------------------------------------------------
// SQLite-backed cache
// ---------------------------------------------------------------------------

export class ModelCache {
  private readonly _dbPath: string;
  readonly mode: string;
  private readonly _writeCounters: Map<string, number> = new Map();
  private readonly _readCounters: Map<string, number> = new Map();

  constructor(dbPath: string, mode: string) {
    this._dbPath = dbPath;
    this.mode = mode;
    this._initDb();
  }

  private _makeKey(testName: string, functionName: string): string {
    return `${testName}\0${functionName}`;
  }

  private _initDb(): void {
    const db = new Database(this._dbPath);
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS llm_cache (
          test_name TEXT NOT NULL,
          function_name TEXT NOT NULL,
          seq INTEGER NOT NULL,
          response TEXT NOT NULL,
          model_name TEXT,
          PRIMARY KEY (test_name, function_name, seq)
        )
      `);
    } finally {
      db.close();
    }
  }

  /**
   * Append a response to the tape for (testName, functionName).
   */
  store(
    testName: string,
    functionName: string,
    response: string,
    modelName: string = '',
  ): void {
    const key = this._makeKey(testName, functionName);
    const seq = this._writeCounters.get(key) ?? 0;

    const db = new Database(this._dbPath);
    try {
      // On first store for a key, clear any previous capture
      if (seq === 0) {
        const row = db
          .prepare(
            'SELECT COUNT(*) as cnt FROM llm_cache WHERE test_name = ? AND function_name = ?',
          )
          .get(testName, functionName) as { cnt: number } | undefined;

        if (row && row.cnt > 0) {
          db.prepare(
            'DELETE FROM llm_cache WHERE test_name = ? AND function_name = ?',
          ).run(testName, functionName);
        }
      }

      db.prepare(
        'INSERT INTO llm_cache (test_name, function_name, seq, response, model_name) VALUES (?, ?, ?, ?, ?)',
      ).run(testName, functionName, seq, response, modelName);
    } finally {
      db.close();
    }

    this._writeCounters.set(key, seq + 1);
  }

  /**
   * Read the next response from the tape, advancing the cursor.
   */
  readNext(testName: string, functionName: string): string | null {
    const key = this._makeKey(testName, functionName);
    const seq = this._readCounters.get(key) ?? 0;

    const db = new Database(this._dbPath);
    try {
      const row = db
        .prepare(
          'SELECT response FROM llm_cache WHERE test_name = ? AND function_name = ? AND seq = ?',
        )
        .get(testName, functionName, seq) as { response: string } | undefined;

      if (!row) {
        return null;
      }

      this._readCounters.set(key, seq + 1);
      return row.response;
    } finally {
      db.close();
    }
  }

  /**
   * Delete all cached responses for a test (for re-capture).
   */
  clearTest(testName: string): void {
    const db = new Database(this._dbPath);
    try {
      db.prepare('DELETE FROM llm_cache WHERE test_name = ?').run(testName);
    } finally {
      db.close();
    }

    // Clear counters for this test
    for (const counters of [this._writeCounters, this._readCounters]) {
      for (const k of counters.keys()) {
        if (k.startsWith(testName + '\0')) {
          counters.delete(k);
        }
      }
    }
  }

  /**
   * Return current test name or throw if unset.
   */
  requireTestName(): string {
    const testName = getTestName();
    if (testName === null) {
      throw new Error(
        'LLM cache is active but no test name set. ' +
          'Call setTestName() before invoking the LLM.',
      );
    }
    return testName;
  }
}
