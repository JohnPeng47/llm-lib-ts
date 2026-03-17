/**
 * Main streaming API for unified LLM provider interface.
 * TypeScript port of llm_lib/stream.py
 */

import type {
  Api,
  AssistantMessage,
  Context,
  Model,
  ReasoningEffort,
  StreamOptions,
  SimpleStreamOptions,
  AnthropicOptions,
  OpenAICompletionsOptions,
  OpenAIResponsesOptions,
  GoogleOptions,
  ThinkingConfig,
  ProviderOptions,
} from './types';
import { AssistantMessageEventStream } from './event-stream';
import {
  getOAuthApiKeySync,
  getOAuthProviderForModelProvider,
} from './oauth';

// API key storage
const _apiKeys: Map<string, string> = new Map();

/**
 * Set an API key for a provider.
 */
export function setApiKey(provider: string, key: string): void {
  _apiKeys.set(provider, key);
}

/**
 * Get API key from explicit storage, environment variables, or OAuth credentials.
 *
 * Priority order:
 * 1. Explicitly set API keys (via setApiKey())
 * 2. Environment variables
 * 3. OAuth credentials from ~/.claude/.credentials.json
 */
export function getApiKey(provider: string): string | null {
  // Check explicit keys first
  const key = _apiKeys.get(provider);
  if (key) {
    return key;
  }

  // Fall back to environment variables
  if (provider === 'github-copilot') {
    const copilotKey =
      process.env.COPILOT_GITHUB_TOKEN ??
      process.env.GH_TOKEN ??
      process.env.GITHUB_TOKEN;
    if (copilotKey) {
      return copilotKey;
    }
  }

  const envMap: Record<string, string> = {
    openai: 'OPENAI_API_KEY',
    anthropic: 'ANTHROPIC_API_KEY',
    google: 'GEMINI_API_KEY',
    groq: 'GROQ_API_KEY',
    cerebras: 'CEREBRAS_API_KEY',
    xai: 'XAI_API_KEY',
    openrouter: 'OPENROUTER_API_KEY',
    zai: 'ZAI_API_KEY',
    mistral: 'MISTRAL_API_KEY',
  };

  const envVar = envMap[provider];
  const envKey = envVar ? process.env[envVar] : undefined;
  if (envKey) {
    return envKey;
  }

  // Fall back to OAuth credentials
  const oauthProvider = getOAuthProviderForModelProvider(provider);
  if (oauthProvider) {
    const oauthKey = getOAuthApiKeySync(oauthProvider);
    if (oauthKey) {
      return oauthKey;
    }
  }

  return null;
}

/**
 * Stream a completion from the model.
 *
 * Routes to the appropriate provider based on model.api.
 */
export function stream(
  model: Model,
  context: Context,
  options?: ProviderOptions,
): AssistantMessageEventStream {
  // Get API key
  let apiKey = (options as StreamOptions | undefined)?.apiKey ?? null;
  if (!apiKey) {
    apiKey = getApiKey(model.provider);
  }
  if (!apiKey) {
    throw new Error(`No API key for provider: ${model.provider}`);
  }

  // Ensure options has the api key
  const opts: StreamOptions = { ...(options ?? {}), apiKey };

  // Route to provider based on API type
  const api: Api = model.api;

  switch (api) {
    case 'anthropic-messages': {
      // Lazy import to avoid circular dependencies
      const { streamAnthropic } = require('./providers/anthropic');
      return streamAnthropic(model, context, opts);
    }
    case 'openai-completions': {
      const { streamOpenaiCompletions } = require('./providers/openai-completions');
      return streamOpenaiCompletions(model, context, opts);
    }
    case 'openai-responses': {
      const { streamOpenaiResponses } = require('./providers/openai-responses');
      return streamOpenaiResponses(model, context, opts);
    }
    case 'google-generative-ai': {
      const { streamGoogle } = require('./providers/google');
      return streamGoogle(model, context, opts);
    }
    case 'mistral-conversations': {
      const { streamMistral } = require('./providers/mistral');
      return streamMistral(model, context, opts);
    }
    case 'bedrock-converse-stream': {
      const { streamBedrock } = require('./providers/bedrock');
      return streamBedrock(model, context, opts);
    }
    case 'azure-openai-responses': {
      const { streamAzureOpenaiResponses } = require('./providers/azure-openai-responses');
      return streamAzureOpenaiResponses(model, context, opts);
    }
    default:
      throw new Error(`Unhandled API: ${api}`);
  }
}

/**
 * Complete a message from the model (non-streaming wrapper).
 */
export async function complete(
  model: Model,
  context: Context,
  options?: ProviderOptions,
): Promise<AssistantMessage> {
  const s = stream(model, context, options);
  return s.result();
}

/**
 * Clamp xhigh to high for providers that don't support it.
 */
function _clampReasoning(
  effort: ReasoningEffort | undefined,
): ReasoningEffort | undefined {
  if (effort === 'xhigh') {
    return 'high';
  }
  return effort;
}

/**
 * Map simple options to provider-specific options.
 */
function _mapOptionsForApi(
  model: Model,
  options: SimpleStreamOptions | undefined,
  apiKey: string,
): ProviderOptions {
  const base: Record<string, any> = {
    temperature: options?.temperature,
    maxTokens: options?.maxTokens ?? Math.min(model.maxTokens, 32000),
    apiKey,
  };

  const api = model.api;

  switch (api) {
    case 'anthropic-messages': {
      if (!options?.reasoning) {
        return { ...base, thinkingEnabled: false } as AnthropicOptions;
      }
      const budgets: Record<string, number> = {
        minimal: 1024,
        low: 2048,
        medium: 8192,
        high: 16384,
      };
      const effort = _clampReasoning(options.reasoning);
      return {
        ...base,
        thinkingEnabled: true,
        thinkingBudgetTokens: budgets[effort ?? 'minimal'] ?? 1024,
      } as AnthropicOptions;
    }
    case 'openai-completions': {
      return {
        ...base,
        reasoningEffort: options ? _clampReasoning(options.reasoning) : undefined,
      } as OpenAICompletionsOptions;
    }
    case 'openai-responses': {
      return {
        ...base,
        reasoningEffort: options ? _clampReasoning(options.reasoning) : undefined,
      } as OpenAIResponsesOptions;
    }
    case 'google-generative-ai': {
      if (!options?.reasoning) {
        return {
          ...base,
          thinking: { enabled: false } as ThinkingConfig,
        } as GoogleOptions;
      }
      const budgets: Record<string, number> = {
        minimal: 1024,
        low: 2048,
        medium: 8192,
        high: 16384,
      };
      const effort = _clampReasoning(options.reasoning);
      return {
        ...base,
        thinking: {
          enabled: true,
          budgetTokens: budgets[effort ?? 'minimal'] ?? 1024,
        } as ThinkingConfig,
      } as GoogleOptions;
    }
    case 'mistral-conversations':
      return base as StreamOptions;

    case 'bedrock-converse-stream':
      return base as StreamOptions;

    case 'azure-openai-responses': {
      return {
        ...base,
        reasoningEffort: options ? _clampReasoning(options.reasoning) : undefined,
      } as OpenAIResponsesOptions;
    }
    default:
      throw new Error(`Unhandled API in _mapOptionsForApi: ${api}`);
  }
}

/**
 * Stream with simplified reasoning options.
 *
 * Maps reasoning effort to provider-specific options automatically.
 */
export function streamSimple(
  model: Model,
  context: Context,
  options?: SimpleStreamOptions,
): AssistantMessageEventStream {
  let apiKey = options?.apiKey ?? null;
  if (!apiKey) {
    apiKey = getApiKey(model.provider);
  }
  if (!apiKey) {
    throw new Error(`No API key for provider: ${model.provider}`);
  }

  const providerOptions = _mapOptionsForApi(model, options, apiKey);
  return stream(model, context, providerOptions);
}

/**
 * Complete with simplified reasoning options (non-streaming).
 */
export async function completeSimple(
  model: Model,
  context: Context,
  options?: SimpleStreamOptions,
): Promise<AssistantMessage> {
  const s = streamSimple(model, context, options);
  return s.result();
}
