/**
 * Helpers for building provider options from SimpleStreamOptions.
 * TypeScript port of llm_lib/providers/simple_options.py
 */

import type {
  Model,
  SimpleStreamOptions,
  StreamOptions,
  ThinkingLevel,
} from '../types';

/**
 * Extract common fields from SimpleStreamOptions into a StreamOptions-like object.
 */
export function buildBaseOptions(
  model: Model,
  options?: SimpleStreamOptions,
  apiKey?: string,
): StreamOptions {
  const maxTokens =
    options?.maxTokens ?? Math.min(model.maxTokens, 32000);

  return {
    temperature: options?.temperature,
    maxTokens,
    apiKey: apiKey ?? options?.apiKey,
    cacheRetention: options?.cacheRetention,
    sessionId: options?.sessionId,
    headers: options?.headers,
    maxRetryDelayMs: options?.maxRetryDelayMs,
    metadata: options?.metadata,
  };
}

/**
 * Map 'xhigh' to 'high', pass through other levels.
 * Returns undefined if input is undefined.
 */
export function clampReasoning(
  effort?: ThinkingLevel,
): ThinkingLevel | undefined {
  if (effort === undefined) {
    return undefined;
  }
  return effort === 'xhigh' ? 'high' : effort;
}

/**
 * Return [maxTokens, thinkingBudget] adjusted for the given reasoning level.
 *
 * Default budgets per level: minimal=1024, low=2048, medium=8192, high=16384.
 * customBudgets can override any of these.
 */
export function adjustMaxTokensForThinking(
  baseMaxTokens: number,
  modelMaxTokens: number,
  reasoningLevel: ThinkingLevel,
  customBudgets?: Record<string, number>,
): [number, number] {
  const defaultBudgets: Record<string, number> = {
    minimal: 1024,
    low: 2048,
    medium: 8192,
    high: 16384,
  };
  const budgets = { ...defaultBudgets, ...customBudgets };

  const minOutputTokens = 1024;
  const level = clampReasoning(reasoningLevel) ?? 'minimal';
  let thinkingBudget = budgets[level] ?? 1024;

  let maxTokens = Math.min(baseMaxTokens + thinkingBudget, modelMaxTokens);

  if (maxTokens <= thinkingBudget) {
    thinkingBudget = Math.max(0, maxTokens - minOutputTokens);
  }

  return [maxTokens, thinkingBudget];
}
