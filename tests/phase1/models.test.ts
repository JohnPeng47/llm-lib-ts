import { describe, it, expect } from 'vitest';
import {
  registerModel,
  getModel,
  getModelById,
  getProviders,
  getModels,
  supportsXhigh,
  modelsAreEqual,
  calculateCost,
} from '../../src/models';
import { Usage, Cost } from '../../src/types';
import type { Model } from '../../src/types';

// Models are already registered on import of models.ts

describe('registerModel and getModel', () => {
  it('retrieves a registered model by provider and id', () => {
    const model = getModel('anthropic', 'claude-3-haiku-20240307');
    expect(model.id).toBe('claude-3-haiku-20240307');
    expect(model.provider).toBe('anthropic');
    expect(model.name).toBe('Claude Haiku 3');
  });

  it('throws for unknown provider', () => {
    expect(() => getModel('nonexistent-provider', 'any')).toThrow('Unknown provider');
  });

  it('throws for unknown model in valid provider', () => {
    expect(() => getModel('anthropic', 'nonexistent-model')).toThrow('Unknown model');
  });
});

describe('getModelById', () => {
  it('finds model across providers', () => {
    const model = getModelById('gpt-4o');
    expect(model.id).toBe('gpt-4o');
    expect(model.provider).toBe('openai');
  });

  it('finds anthropic model', () => {
    const model = getModelById('claude-opus-4-6');
    expect(model.provider).toBe('anthropic');
  });

  it('throws for unknown model id', () => {
    expect(() => getModelById('nonexistent-model-xyz')).toThrow('Unknown model');
  });
});

describe('getProviders', () => {
  it('returns all registered providers', () => {
    const providers = getProviders();
    expect(providers).toContain('anthropic');
    expect(providers).toContain('openai');
    expect(providers.length).toBeGreaterThan(0);
  });
});

describe('getModels', () => {
  it('returns models for a provider', () => {
    const models = getModels('anthropic');
    expect(models.length).toBeGreaterThan(0);
    expect(models.every((m) => m.provider === 'anthropic')).toBe(true);
  });

  it('returns empty array for unknown provider', () => {
    const models = getModels('nonexistent-provider');
    expect(models).toEqual([]);
  });
});

describe('supportsXhigh', () => {
  it('returns true for gpt-5.2', () => {
    const model = getModelById('gpt-5.2');
    expect(supportsXhigh(model)).toBe(true);
  });

  it('returns true for claude-opus-4-6', () => {
    const model = getModelById('claude-opus-4-6');
    expect(supportsXhigh(model)).toBe(true);
  });

  it('returns false for claude-3-haiku', () => {
    const model = getModelById('claude-3-haiku-20240307');
    expect(supportsXhigh(model)).toBe(false);
  });

  it('returns false for gpt-4o', () => {
    const model = getModelById('gpt-4o');
    expect(supportsXhigh(model)).toBe(false);
  });
});

describe('modelsAreEqual', () => {
  it('returns true for same model', () => {
    const a = getModelById('gpt-4o');
    const b = getModelById('gpt-4o');
    expect(modelsAreEqual(a, b)).toBe(true);
  });

  it('returns false for different models', () => {
    const a = getModelById('gpt-4o');
    const b = getModelById('gpt-4o-mini');
    expect(modelsAreEqual(a, b)).toBe(false);
  });

  it('handles nulls', () => {
    expect(modelsAreEqual(null, null)).toBe(true);
    expect(modelsAreEqual(null, undefined)).toBe(false);
    expect(modelsAreEqual(getModelById('gpt-4o'), null)).toBe(false);
  });
});

describe('calculateCost', () => {
  it('populates cost fields on usage', () => {
    const model = getModelById('claude-3-haiku-20240307');
    const usage = new Usage({
      input: 1000,
      output: 500,
      cacheRead: 200,
      cacheWrite: 100,
    });
    calculateCost(model, usage);
    expect(usage.cost.input).toBeCloseTo(1000 * model.cost.input / 1_000_000);
    expect(usage.cost.output).toBeCloseTo(500 * model.cost.output / 1_000_000);
    expect(usage.cost.total).toBeGreaterThan(0);
    expect(usage.cost.total).toBeCloseTo(
      usage.cost.input + usage.cost.output + usage.cost.cacheRead + usage.cost.cacheWrite,
    );
  });
});
