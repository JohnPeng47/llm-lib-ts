/**
 * Model registry for unified LLM provider interface.
 * TypeScript port of llm_lib/models.py
 */
import type { Model, ModelCost, Usage } from './types.js';

// Model registry: provider -> modelId -> Model
const _models: Map<string, Map<string, Model>> = new Map();

export function registerModel(model: Model): Model {
  let providerMap = _models.get(model.provider);
  if (!providerMap) {
    providerMap = new Map();
    _models.set(model.provider, providerMap);
  }
  providerMap.set(model.id, model);
  return model;
}

export function getModel(provider: string, modelId: string): Model {
  const providerMap = _models.get(provider);
  if (!providerMap) {
    throw new Error(`Unknown provider: ${provider}`);
  }
  const model = providerMap.get(modelId);
  if (!model) {
    throw new Error(`Unknown model: ${modelId} for provider ${provider}`);
  }
  return model;
}

export function getModelById(modelId: string): Model {
  for (const providerMap of _models.values()) {
    const model = providerMap.get(modelId);
    if (model) return model;
  }
  throw new Error(`Unknown model: ${modelId}`);
}

export function getProviders(): string[] {
  return Array.from(_models.keys());
}

export function getModels(provider: string): Model[] {
  const providerMap = _models.get(provider);
  if (!providerMap) return [];
  return Array.from(providerMap.values());
}

export function supportsXhigh(model: Model): boolean {
  const id = model.id.toLowerCase();
  const families = ['gpt-5.2', 'gpt-5.3', 'gpt-5.4', 'opus-4-6', 'opus-4.6'];
  return families.some((f) => id.includes(f));
}

export function modelsAreEqual(a: Model | null | undefined, b: Model | null | undefined): boolean {
  if (a == null || b == null) return a === b;
  return a.id === b.id && a.provider === b.provider;
}

export function calculateCost(model: Model, usage: Usage): void {
  usage.cost.input = (usage.input * model.cost.input) / 1_000_000;
  usage.cost.output = (usage.output * model.cost.output) / 1_000_000;
  usage.cost.cacheRead = (usage.cacheRead * model.cost.cacheRead) / 1_000_000;
  usage.cost.cacheWrite = (usage.cacheWrite * model.cost.cacheWrite) / 1_000_000;
  usage.cost.total =
    usage.cost.input + usage.cost.output + usage.cost.cacheRead + usage.cost.cacheWrite;
}

// ---------------------------------------------------------------------------
// Helper to build ModelCost
// ---------------------------------------------------------------------------
function mc(input: number, output: number, cacheRead = 0, cacheWrite = 0): ModelCost {
  return { input, output, cacheRead, cacheWrite };
}

// ---------------------------------------------------------------------------
// Anthropic models
// ---------------------------------------------------------------------------
const ANTHROPIC_BASE = 'https://api.anthropic.com';

registerModel({
  id: 'claude-3-haiku-20240307', name: 'Claude Haiku 3',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: false, input: ['text', 'image'],
  cost: mc(0.25, 1.25, 0.03, 0.3),
  contextWindow: 200000, maxTokens: 4096,
});

registerModel({
  id: 'claude-3-5-haiku-20241022', name: 'Claude Haiku 3.5',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: false, input: ['text', 'image'],
  cost: mc(0.80, 4.00, 0.08, 1.00),
  contextWindow: 200000, maxTokens: 8192,
});

registerModel({
  id: 'claude-3-5-haiku-latest', name: 'Claude Haiku 3.5 (latest)',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: false, input: ['text', 'image'],
  cost: mc(0.80, 4.00, 0.08, 1.00),
  contextWindow: 200000, maxTokens: 8192,
});

registerModel({
  id: 'claude-3-5-sonnet-20240620', name: 'Claude Sonnet 3.5',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: false, input: ['text', 'image'],
  cost: mc(3.00, 15.00, 0.30, 3.75),
  contextWindow: 200000, maxTokens: 8192,
});

registerModel({
  id: 'claude-3-5-sonnet-20241022', name: 'Claude Sonnet 3.5 v2',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: false, input: ['text', 'image'],
  cost: mc(3.00, 15.00, 0.30, 3.75),
  contextWindow: 200000, maxTokens: 8192,
});

registerModel({
  id: 'claude-3-7-sonnet-20250219', name: 'Claude Sonnet 3.7',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(3.00, 15.00, 0.30, 3.75),
  contextWindow: 200000, maxTokens: 64000,
});

registerModel({
  id: 'claude-3-7-sonnet-latest', name: 'Claude Sonnet 3.7 (latest)',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(3.00, 15.00, 0.30, 3.75),
  contextWindow: 200000, maxTokens: 64000,
});

registerModel({
  id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5 (latest)',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(1.00, 5.00, 0.10, 1.25),
  contextWindow: 200000, maxTokens: 64000,
});

registerModel({
  id: 'claude-haiku-4-5-20251001', name: 'Claude Haiku 4.5',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(1.00, 5.00, 0.10, 1.25),
  contextWindow: 200000, maxTokens: 64000,
});

registerModel({
  id: 'claude-sonnet-4-0', name: 'Claude Sonnet 4 (latest)',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(3.00, 15.00, 0.30, 3.75),
  contextWindow: 200000, maxTokens: 64000,
});

registerModel({
  id: 'claude-sonnet-4-20250514', name: 'Claude Sonnet 4',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(3.00, 15.00, 0.30, 3.75),
  contextWindow: 200000, maxTokens: 64000,
});

registerModel({
  id: 'claude-sonnet-4-5', name: 'Claude Sonnet 4.5 (latest)',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(3.00, 15.00, 0.30, 3.75),
  contextWindow: 200000, maxTokens: 64000,
});

registerModel({
  id: 'claude-sonnet-4-5-20250929', name: 'Claude Sonnet 4.5',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(3.00, 15.00, 0.30, 3.75),
  contextWindow: 200000, maxTokens: 64000,
});

registerModel({
  id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(3.00, 15.00, 0.30, 3.75),
  contextWindow: 200000, maxTokens: 64000,
});

registerModel({
  id: 'claude-opus-4-0', name: 'Claude Opus 4 (latest)',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(15.00, 75.00, 1.50, 18.75),
  contextWindow: 200000, maxTokens: 32000,
});

registerModel({
  id: 'claude-opus-4-20250514', name: 'Claude Opus 4',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(15.00, 75.00, 1.50, 18.75),
  contextWindow: 200000, maxTokens: 32000,
});

registerModel({
  id: 'claude-opus-4-1', name: 'Claude Opus 4.1 (latest)',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(15.00, 75.00, 1.50, 18.75),
  contextWindow: 200000, maxTokens: 32000,
});

registerModel({
  id: 'claude-opus-4-1-20250805', name: 'Claude Opus 4.1',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(15.00, 75.00, 1.50, 18.75),
  contextWindow: 200000, maxTokens: 32000,
});

registerModel({
  id: 'claude-opus-4-5', name: 'Claude Opus 4.5 (latest)',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(5.00, 25.00, 0.50, 6.25),
  contextWindow: 200000, maxTokens: 64000,
});

registerModel({
  id: 'claude-opus-4-5-20251101', name: 'Claude Opus 4.5',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(5.00, 25.00, 0.50, 6.25),
  contextWindow: 200000, maxTokens: 64000,
});

registerModel({
  id: 'claude-opus-4-6', name: 'Claude Opus 4.6',
  api: 'anthropic-messages', provider: 'anthropic', baseUrl: ANTHROPIC_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(5.00, 25.00, 0.50, 6.25),
  contextWindow: 200000, maxTokens: 128000,
});

// ---------------------------------------------------------------------------
// OpenAI models (using openai-responses API)
// ---------------------------------------------------------------------------
const OPENAI_BASE = 'https://api.openai.com/v1';

registerModel({
  id: 'gpt-4o-mini', name: 'GPT-4o mini',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: false, input: ['text', 'image'],
  cost: mc(0.15, 0.60, 0.08, 0.0),
  contextWindow: 128000, maxTokens: 16384,
});

registerModel({
  id: 'gpt-4o', name: 'GPT-4o',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: false, input: ['text', 'image'],
  cost: mc(2.50, 10.00, 1.25, 0.0),
  contextWindow: 128000, maxTokens: 16384,
});

registerModel({
  id: 'gpt-4.1', name: 'GPT-4.1',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: false, input: ['text', 'image'],
  cost: mc(2.00, 8.00, 0.50, 0.0),
  contextWindow: 1047576, maxTokens: 32768,
});

registerModel({
  id: 'gpt-4.1-mini', name: 'GPT-4.1 mini',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: false, input: ['text', 'image'],
  cost: mc(0.40, 1.60, 0.10, 0.0),
  contextWindow: 1047576, maxTokens: 32768,
});

registerModel({
  id: 'gpt-4.1-nano', name: 'GPT-4.1 nano',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: false, input: ['text', 'image'],
  cost: mc(0.10, 0.40, 0.03, 0.0),
  contextWindow: 1047576, maxTokens: 32768,
});

registerModel({
  id: 'gpt-5', name: 'GPT-5',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(1.25, 10.00, 0.125, 0.0),
  contextWindow: 400000, maxTokens: 128000,
});

registerModel({
  id: 'gpt-5-mini', name: 'GPT-5 Mini',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(0.25, 2.00, 0.025, 0.0),
  contextWindow: 400000, maxTokens: 128000,
});

registerModel({
  id: 'gpt-5-nano', name: 'GPT-5 Nano',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(0.05, 0.40, 0.005, 0.0),
  contextWindow: 400000, maxTokens: 128000,
});

registerModel({
  id: 'gpt-5-pro', name: 'GPT-5 Pro',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(15.00, 120.00, 0.0, 0.0),
  contextWindow: 400000, maxTokens: 272000,
});

registerModel({
  id: 'gpt-5-codex', name: 'GPT-5-Codex',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(1.25, 10.00, 0.125, 0.0),
  contextWindow: 400000, maxTokens: 128000,
});

registerModel({
  id: 'gpt-5.1', name: 'GPT-5.1',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(1.25, 10.00, 0.13, 0.0),
  contextWindow: 400000, maxTokens: 128000,
});

registerModel({
  id: 'gpt-5.1-codex', name: 'GPT-5.1 Codex',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(1.25, 10.00, 0.125, 0.0),
  contextWindow: 400000, maxTokens: 128000,
});

registerModel({
  id: 'gpt-5.1-codex-mini', name: 'GPT-5.1 Codex mini',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(0.25, 2.00, 0.025, 0.0),
  contextWindow: 400000, maxTokens: 128000,
});

registerModel({
  id: 'gpt-5.2', name: 'GPT-5.2',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: true, input: ['text', 'image'],
  cost: mc(1.75, 14.00, 0.175, 0.0),
  contextWindow: 400000, maxTokens: 128000,
});

registerModel({
  id: 'codex-mini-latest', name: 'Codex Mini',
  api: 'openai-responses', provider: 'openai', baseUrl: OPENAI_BASE,
  reasoning: true, input: ['text'],
  cost: mc(1.50, 6.00, 0.375, 0.0),
  contextWindow: 200000, maxTokens: 100000,
});

// ---------------------------------------------------------------------------
// xAI models
// ---------------------------------------------------------------------------
const XAI_BASE = 'https://api.x.ai/v1';

registerModel({
  id: 'grok-2', name: 'Grok 2',
  api: 'openai-completions', provider: 'xai', baseUrl: XAI_BASE,
  reasoning: false, input: ['text'],
  cost: mc(2.00, 10.00, 2.00, 0.0),
  contextWindow: 131072, maxTokens: 8192,
});

registerModel({
  id: 'grok-3', name: 'Grok 3',
  api: 'openai-completions', provider: 'xai', baseUrl: XAI_BASE,
  reasoning: false, input: ['text'],
  cost: mc(3.00, 15.00, 0.75, 0.0),
  contextWindow: 131072, maxTokens: 131072,
});

registerModel({
  id: 'grok-4', name: 'Grok 4',
  api: 'openai-completions', provider: 'xai', baseUrl: XAI_BASE,
  reasoning: true, input: ['text'],
  cost: mc(3.00, 15.00, 0.75, 0.0),
  contextWindow: 256000, maxTokens: 131072,
});

// ---------------------------------------------------------------------------
// Groq models
// ---------------------------------------------------------------------------
const GROQ_BASE = 'https://api.groq.com/openai/v1';

registerModel({
  id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B (Groq)',
  api: 'openai-completions', provider: 'groq', baseUrl: GROQ_BASE,
  reasoning: false, input: ['text'],
  cost: mc(0.59, 0.79, 0.0, 0.0),
  contextWindow: 128000, maxTokens: 32768,
});

// ---------------------------------------------------------------------------
// Cerebras models
// ---------------------------------------------------------------------------
const CEREBRAS_BASE = 'https://api.cerebras.ai/v1';

registerModel({
  id: 'llama3.1-8b', name: 'Llama 3.1 8B (Cerebras)',
  api: 'openai-completions', provider: 'cerebras', baseUrl: CEREBRAS_BASE,
  reasoning: false, input: ['text'],
  cost: mc(0.10, 0.10, 0.0, 0.0),
  contextWindow: 128000, maxTokens: 8192,
});

// ---------------------------------------------------------------------------
// Mistral models
// ---------------------------------------------------------------------------
const MISTRAL_BASE = 'https://api.mistral.ai/v1';

registerModel({
  id: 'mistral-large-latest', name: 'Mistral Large',
  api: 'mistral-conversations', provider: 'mistral', baseUrl: MISTRAL_BASE,
  reasoning: false, input: ['text', 'image'],
  cost: mc(2.00, 6.00, 0.0, 0.0),
  contextWindow: 131072, maxTokens: 131072,
});
