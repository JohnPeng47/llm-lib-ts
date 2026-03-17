import { describe, it, expect } from 'vitest';
import { sanitizeSurrogates } from '../../../src/utils/sanitize-unicode';

describe('sanitizeSurrogates', () => {
  it('removes lone high surrogates', () => {
    const input = 'hello\uD800world';
    const result = sanitizeSurrogates(input);
    expect(result).toBe('helloworld');
  });

  it('removes lone low surrogates', () => {
    const input = 'hello\uDC00world';
    const result = sanitizeSurrogates(input);
    expect(result).toBe('helloworld');
  });

  it('preserves valid surrogate pairs', () => {
    // U+1F600 (Grinning Face) = \uD83D\uDE00
    const input = 'hello \uD83D\uDE00 world';
    const result = sanitizeSurrogates(input);
    expect(result).toBe('hello \uD83D\uDE00 world');
  });

  it('passes through normal text unchanged', () => {
    const input = 'Hello, world! This is normal ASCII text.';
    const result = sanitizeSurrogates(input);
    expect(result).toBe(input);
  });

  it('passes through empty string', () => {
    expect(sanitizeSurrogates('')).toBe('');
  });

  it('handles text with accented characters', () => {
    const input = 'cafe\u0301 na\u00EFve';
    const result = sanitizeSurrogates(input);
    expect(result).toBe(input);
  });
});
