import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { extractJson, getJsonSchemaPrompt, parseResponse } from '../../src/structured';

describe('extractJson', () => {
  it('extracts JSON from markdown code block', () => {
    const response = 'Here is the result:\n```json\n{"name": "test"}\n```\nDone.';
    const result = extractJson(response);
    expect(JSON.parse(result)).toEqual({ name: 'test' });
  });

  it('extracts JSON from raw text with surrounding content', () => {
    const response = 'The answer is {"value": 42} and that is all.';
    const result = extractJson(response);
    expect(JSON.parse(result)).toEqual({ value: 42 });
  });

  it('handles nested braces', () => {
    const response = 'Result: {"a": {"b": {"c": 1}}}';
    const result = extractJson(response);
    expect(JSON.parse(result)).toEqual({ a: { b: { c: 1 } } });
  });

  it('handles braces inside strings', () => {
    const response = '{"text": "hello {world}"}';
    const result = extractJson(response);
    expect(JSON.parse(result)).toEqual({ text: 'hello {world}' });
  });

  it('returns input when no JSON found', () => {
    const response = 'No JSON here at all';
    const result = extractJson(response);
    expect(result).toBe(response);
  });

  it('handles incomplete JSON (no closing brace)', () => {
    const response = 'Start: {"key": "value"';
    const result = extractJson(response);
    // Should return from the first brace to end
    expect(result).toContain('"key"');
  });
});

describe('getJsonSchemaPrompt', () => {
  it('produces valid output for a zod object schema', () => {
    const schema = z.object({
      name: z.string(),
      age: z.number(),
    });
    const prompt = getJsonSchemaPrompt(schema);
    expect(prompt).toContain('JSON');
    expect(prompt).toContain('schema');
    expect(prompt).toContain('name');
    expect(prompt).toContain('age');
  });

  it('includes instructions', () => {
    const schema = z.object({ foo: z.string() });
    const prompt = getJsonSchemaPrompt(schema);
    expect(prompt).toContain('Return ONLY the JSON object');
    expect(prompt).toContain('required fields');
  });
});

describe('parseResponse', () => {
  it('validates against schema', () => {
    const schema = z.object({
      name: z.string(),
      count: z.number(),
    });
    const response = '```json\n{"name": "test", "count": 5}\n```';
    const result = parseResponse(response, schema);
    expect(result).toEqual({ name: 'test', count: 5 });
  });

  it('throws on invalid data', () => {
    const schema = z.object({
      name: z.string(),
      count: z.number(),
    });
    const response = '{"name": "test", "count": "not a number"}';
    expect(() => parseResponse(response, schema)).toThrow();
  });

  it('extracts from surrounding text before validation', () => {
    const schema = z.object({ value: z.boolean() });
    const response = 'The result is {"value": true} as expected.';
    const result = parseResponse(response, schema);
    expect(result).toEqual({ value: true });
  });
});
