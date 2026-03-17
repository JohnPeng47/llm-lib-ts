import { describe, it, expect, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { ModelCache, setTestName, getTestName } from '../../src/cache';

function makeTempDb(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'llm-cache-test-'));
  return path.join(dir, 'test.db');
}

let tempFiles: string[] = [];

afterEach(() => {
  for (const f of tempFiles) {
    try {
      fs.unlinkSync(f);
      fs.rmdirSync(path.dirname(f));
    } catch {
      // ignore
    }
  }
  tempFiles = [];
});

describe('ModelCache', () => {
  it('store and readNext round-trip', () => {
    const dbPath = makeTempDb();
    tempFiles.push(dbPath);
    const cache = new ModelCache(dbPath, 'capture');

    cache.store('test1', 'fn1', 'response-1', 'model-a');
    cache.store('test1', 'fn1', 'response-2', 'model-a');

    const replay = new ModelCache(dbPath, 'replay');
    const r1 = replay.readNext('test1', 'fn1');
    const r2 = replay.readNext('test1', 'fn1');
    const r3 = replay.readNext('test1', 'fn1');

    expect(r1).toBe('response-1');
    expect(r2).toBe('response-2');
    expect(r3).toBeNull();
  });

  it('sequential reads advance cursor', () => {
    const dbPath = makeTempDb();
    tempFiles.push(dbPath);
    const cache = new ModelCache(dbPath, 'capture');

    cache.store('t', 'f', 'a');
    cache.store('t', 'f', 'b');
    cache.store('t', 'f', 'c');

    const replay = new ModelCache(dbPath, 'replay');
    expect(replay.readNext('t', 'f')).toBe('a');
    expect(replay.readNext('t', 'f')).toBe('b');
    expect(replay.readNext('t', 'f')).toBe('c');
    expect(replay.readNext('t', 'f')).toBeNull();
  });

  it('clearTest removes entries for that test', () => {
    const dbPath = makeTempDb();
    tempFiles.push(dbPath);
    const cache = new ModelCache(dbPath, 'capture');

    cache.store('testA', 'fn1', 'value-a');
    cache.store('testB', 'fn1', 'value-b');
    cache.clearTest('testA');

    const replay = new ModelCache(dbPath, 'replay');
    expect(replay.readNext('testA', 'fn1')).toBeNull();
    expect(replay.readNext('testB', 'fn1')).toBe('value-b');
  });

  it('requireTestName throws when no test name set', () => {
    const dbPath = makeTempDb();
    tempFiles.push(dbPath);
    const cache = new ModelCache(dbPath, 'replay');

    // Clear any env var
    const orig = process.env.LLM_CACHE_TEST_NAME;
    delete process.env.LLM_CACHE_TEST_NAME;
    setTestName(undefined as unknown as string);

    try {
      // Reset the module-level test name
      expect(() => cache.requireTestName()).toThrow('no test name set');
    } finally {
      if (orig) process.env.LLM_CACHE_TEST_NAME = orig;
    }
  });
});

describe('setTestName / getTestName', () => {
  it('sets and gets test name', () => {
    setTestName('my-test');
    expect(getTestName()).toBe('my-test');
  });
});
