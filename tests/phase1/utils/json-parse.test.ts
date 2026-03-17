import { describe, it, expect } from 'vitest';
import { parseStreamingJson } from '../../../src/utils/json-parse';

describe('parseStreamingJson', () => {
  it('parses complete JSON', () => {
    const result = parseStreamingJson('{"key": "value", "num": 42}');
    expect(result).toEqual({ key: 'value', num: 42 });
  });

  it('handles incomplete JSON with missing closing braces', () => {
    const result = parseStreamingJson('{"key": "value"');
    expect(result).toEqual({ key: 'value' });
  });

  it('handles incomplete JSON with nested objects', () => {
    const result = parseStreamingJson('{"a": {"b": 1}');
    expect(result).toEqual({ a: { b: 1 } });
  });

  it('returns empty object for null input', () => {
    expect(parseStreamingJson(null)).toEqual({});
  });

  it('returns empty object for empty string', () => {
    expect(parseStreamingJson('')).toEqual({});
  });

  it('returns empty object for whitespace-only input', () => {
    expect(parseStreamingJson('   ')).toEqual({});
  });

  it('returns empty object for non-dict JSON (array)', () => {
    expect(parseStreamingJson('[1, 2, 3]')).toEqual({});
  });

  it('returns empty object for non-dict JSON (string)', () => {
    expect(parseStreamingJson('"hello"')).toEqual({});
  });

  it('returns empty object for non-dict JSON (number)', () => {
    expect(parseStreamingJson('42')).toEqual({});
  });
});
