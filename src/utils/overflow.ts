/**
 * Context overflow detection across LLM providers.
 * TypeScript port of llm_lib/utils/overflow.py
 */
import type { AssistantMessage } from '../types.js';

export const OVERFLOW_PATTERNS: RegExp[] = [
  /prompt is too long/i,                               // Anthropic
  /input is too long for requested model/i,            // Amazon Bedrock
  /exceeds the context window/i,                       // OpenAI
  /input token count.*exceeds the maximum/i,           // Google
  /maximum prompt length is \d+/i,                     // xAI
  /reduce the length of the messages/i,                // Groq
  /maximum context length is \d+ tokens/i,             // OpenRouter
  /exceeds the limit of \d+/i,                          // GitHub Copilot
  /exceeds the available context size/i,               // llama.cpp
  /greater than the context length/i,                  // LM Studio
  /context window exceeds limit/i,                     // MiniMax
  /exceeded model token limit/i,                       // Kimi
  /too large for model with \d+ maximum context length/i, // Mistral
  /model_context_window_exceeded/i,                    // z.ai
  /context[_ ]length[_ ]exceeded/i,                    // Generic
  /too many tokens/i,                                  // Generic
  /token limit exceeded/i,                             // Generic
];

// Cerebras: 400/413 with no body
const CEREBRAS_PATTERN = /^4(?:00|13)\s*(?:status code)?\s*\(no body\)/i;

export function isContextOverflow(
  message: AssistantMessage,
  contextWindow?: number,
): boolean {
  // Case 1: error message patterns
  if (message.stopReason === 'error' && message.errorMessage) {
    if (OVERFLOW_PATTERNS.some((p) => p.test(message.errorMessage!))) {
      return true;
    }
    if (CEREBRAS_PATTERN.test(message.errorMessage)) {
      return true;
    }
  }

  // Case 2: silent overflow
  if (contextWindow && message.stopReason === 'stop') {
    const inputTokens = message.usage.input + message.usage.cacheRead;
    if (inputTokens > contextWindow) {
      return true;
    }
  }

  return false;
}

export function getOverflowPatterns(): RegExp[] {
  return [...OVERFLOW_PATTERNS];
}
