import { describe, it, expect } from 'vitest';
import { shortHash } from '../../../src/utils/hash';

describe('shortHash', () => {
  it('produces deterministic output', () => {
    const a = shortHash('hello world');
    const b = shortHash('hello world');
    expect(a).toBe(b);
  });

  it('produces different values for different inputs', () => {
    const a = shortHash('hello');
    const b = shortHash('world');
    expect(a).not.toBe(b);
  });

  it('handles empty string', () => {
    const result = shortHash('');
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });

  it('returns a string of alphanumeric characters', () => {
    const result = shortHash('test input');
    expect(result).toMatch(/^[0-9a-z]+$/);
  });
});
