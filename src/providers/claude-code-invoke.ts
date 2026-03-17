/**
 * Claude Code invoke provider stub.
 * TypeScript port of llm_lib/providers/claude_code_invoke.py
 *
 * Uses `claude -p --output-format json` (print mode) instead of PTY-based
 * TUI interaction.
 */

import type { Usage } from '../types';

export interface LMPResponse {
  content: string;
  completion: any;
  usage?: Usage;
}

/**
 * Extract JSON from a response string using stack-based brace matching.
 */
export function extractJson(response: string): string {
  // First try to extract from markdown code blocks
  if (response.includes('```json')) {
    const parts = response.split('```json');
    if (parts.length > 1) {
      const endParts = parts[1].split('```');
      if (endParts.length > 0) {
        return endParts[0];
      }
    }
  }

  // Find the first opening brace
  const startIdx = response.indexOf('{');
  if (startIdx === -1) {
    return response;
  }

  // Use stack-based parsing to find matching closing brace
  const stack: string[] = [];
  for (let i = startIdx; i < response.length; i++) {
    const char = response[i];
    if (char === '{') {
      stack.push(char);
    } else if (char === '}') {
      stack.pop();
      if (stack.length === 0) {
        return response.slice(startIdx, i + 1);
      }
    }
  }

  return response.slice(startIdx);
}

/**
 * Client for invoking Claude Code in print mode.
 */
export class ClaudeCodeInvokeClient {
  private readonly _claudePath: string;

  constructor(claudePath: string = 'claude') {
    this._claudePath = claudePath;
  }

  get modelName(): string {
    return 'claude-code-invoke';
  }

  /**
   * Invoke Claude Code asynchronously.
   */
  async ainvoke(
    prompt: string,
    _responseFormat: any = null,
    _maxRetries: number = 3,
    _options?: { oauth?: boolean },
  ): Promise<LMPResponse> {
    throw new Error('Not implemented: ClaudeCodeInvokeClient.ainvoke');
  }

  /**
   * Invoke Claude Code (returns a Promise).
   */
  invoke(
    prompt: string,
    responseFormat: any = null,
    maxRetries: number = 3,
    options?: { oauth?: boolean },
  ): Promise<LMPResponse> {
    return this.ainvoke(prompt, responseFormat, maxRetries, options);
  }
}
