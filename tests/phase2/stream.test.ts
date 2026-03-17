import { describe, it, expect, afterEach } from 'vitest';
import { setApiKey, getApiKey, stream } from '../../src/stream';
import type { Model, Context } from '../../src/types';

describe('setApiKey / getApiKey', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    // Restore env
    for (const key of Object.keys(process.env)) {
      if (!(key in originalEnv)) {
        delete process.env[key];
      }
    }
  });

  it('stores and retrieves an API key', () => {
    setApiKey('test-provider', 'test-key-123');
    expect(getApiKey('test-provider')).toBe('test-key-123');
  });

  it('returns null for unset provider without env var', () => {
    // Use a provider name that won't match any env vars or OAuth
    const result = getApiKey('completely-unknown-provider-xyz');
    expect(result === null || typeof result === 'string').toBe(true);
  });

  it('prefers explicit key over env var', () => {
    process.env.OPENAI_API_KEY = 'env-key';
    setApiKey('openai', 'explicit-key');
    expect(getApiKey('openai')).toBe('explicit-key');
  });
});

describe('stream', () => {
  it('routes to correct provider based on model.api', () => {
    const model: Model = {
      id: 'test-model',
      name: 'Test',
      api: 'anthropic-messages',
      provider: 'test-no-key-provider',
      baseUrl: 'https://api.anthropic.com',
      reasoning: false,
      input: ['text'],
      cost: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 100000,
      maxTokens: 4096,
    };
    const context: Context = {
      messages: [{ role: 'user', content: 'hi', timestamp: Date.now() }],
    };

    // Should throw because there is no API key for 'test-no-key-provider'
    expect(() => stream(model, context)).toThrow('No API key');
  });

  it('throws for unhandled API type', () => {
    const model = {
      id: 'test',
      name: 'Test',
      api: 'nonexistent-api' as any,
      provider: 'test',
      baseUrl: 'https://example.com',
      reasoning: false,
      input: ['text' as const],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 1000,
      maxTokens: 100,
    };
    const context: Context = {
      messages: [{ role: 'user', content: 'hi', timestamp: Date.now() }],
    };

    // Set a fake key so we get past the API key check
    setApiKey('test', 'fake-key');
    expect(() => stream(model, context)).toThrow('Unhandled API');
  });
});
